#!/usr/bin/env node
/** @file Builds complete, major and exact-release packages from frozen NIST sources, failing before publication on any error. */
import { lstat, mkdir, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { generateDeclaration, generateMetaschema, createModelMetadata } from '../src/generator.mjs'
import { createEnrichedDistributionFiles } from '../src/enriched-distributions.mjs'
import { canonicalJson, compareStrings, loadSources, sha256 } from '../src/sources.mjs'

/** Maintained code and toolchain identities resolve against this project, independently of caller CWD. */
const ROOT = fileURLToPath(new URL('../', import.meta.url))

/**
 * Freeze maintained implementation identities before compilation and detect edits before promotion.
 * @returns {Promise<object>} Exact implementation, dependency-lock and runtime identities.
 */
export async function captureToolchain() {
  const generator = []
  const implementation = []
  for (const directory of ['src', 'types', 'scripts'])
    for (const name of (await readdir(join(ROOT, directory))).sort(compareStrings)) implementation.push(`${directory}/${name}`)
  for (const path of [
    ...implementation,
    'generator.lock.json',
    'node_modules/oscal-typescript-generator/src/generator.mjs',
    'package.json',
    '.node-version',
    'LICENSE',
    'NOTICE',
    'README.md',
    'docs/architecture.md',
    'docs/reproducibility.md'
  ])
    generator.push({ path, sha256: sha256(await readFile(join(ROOT, path))) })
  return {
    nodeVersion: process.version,
    packageLockSha256: sha256(await readFile(join(ROOT, 'package-lock.json'))),
    generator
  }
}

/**
 * Generate every selected declaration into an unused artifact directory with an exact deterministic receipt.
 * @param {{root?: string, output: string, lockPath?: string}} options - Explicit source checkout, new output and lock selection.
 * @returns {Promise<object>} Receipt binding every selected source, generator and packaged file.
 */
export async function buildDistributions({ root = ROOT, output, lockPath = 'sources.lock.json' }) {
  const destination = resolve(output)
  const existing = await lstat(destination).catch(/** Handles a rejected operation while preserving the caller's explicit failure behavior. @param error Input for this callback. @returns Callback result for the stated operation. */ (error) => {
    if (error.code !== 'ENOENT') throw error
    return null
  })
  if (existing) throw new Error(`Output already exists; choose a new directory: ${destination}`)
  const toolchain = await captureToolchain()
  const project = JSON.parse(await readFile(join(ROOT, 'package.json'), 'utf8'))
  const licenseText = await readFile(join(ROOT, 'LICENSE'), 'utf8')
  const input = await loadSources({ root, lockPath })
  const base = JSON.parse(await readFile(join(ROOT, 'generator.lock.json'), 'utf8'))
  const generator = { repository: 'https://github.com/dmblack/oscal-metaschema-typescript',
    base: { repository: base.repository, commit: base.commit },
    implementationSha256: sha256(canonicalJson(toolchain.generator)), sourceLockSha256: input.lockSha256,
    dependencyLockSha256: toolchain.packageLockSha256, nodeVersion: toolchain.nodeVersion }
  const graphs = new Map()
  const models = new Map()
  for (const release of input.enrichedReleases) {
    const graph = generateMetaschema(release)
    graphs.set(release.tag, graph)
    process.stderr.write(`Interpreted ${release.tag}: ${graph.definitions.length} definitions, ${graph.constraints.length} constraints\n`)
  }
  const declarations = []
  for (const source of input.schemas) {
    models.set(`${source.tag}/${source.model}`, createModelMetadata(graphs.get(source.tag), source, generator))
    const generated = await generateDeclaration({
      schemaText: source.schemaText,
      expectedSha256: source.sha256,
      sourceUrl: source.url,
      name: 'Document'
    })
    declarations.push({
      tag: source.tag,
      model: source.model,
      declaration: generated.declaration,
      sourceSha256: source.sha256,
      sourceUrl: source.url,
      sourceCommit: source.sourceCommit,
      schemaId: source.schemaId,
      metaschema: source.metaschema,
      rootType: generated.rootType,
      declarationSha256: sha256(generated.declaration)
    })
    process.stderr.write(`Generated ${source.tag}/${source.model}\n`)
  }
  const files = createEnrichedDistributionFiles({
    declarations,
    version: project.version,
    licenseText,
    notices: input.notices,
    graphs, models, schemas: input.schemas, lock: input.lock,
    metadataTypes: await readFile(join(ROOT, 'types/metadata.d.ts'), 'utf8'),
    runtime: await readFile(join(ROOT, 'src/runtime.mjs'), 'utf8'),
    noticeText: await readFile(join(ROOT, 'NOTICE'), 'utf8'),
    documentation: new Map(await Promise.all(['README.md', 'docs/architecture.md', 'docs/reproducibility.md'].map(/** Projects the current entry as [path, await readFile(join(ROOT, path), 'utf8')]. @param path Input for this callback. @returns Callback result for the stated operation. */ async (path) => [path, await readFile(join(ROOT, path), 'utf8')])))
  })
  files.sort(/** Compares two entries to establish deterministic output ordering. @param left Input for this callback. @param right Input for this callback. @returns Callback result for the stated operation. */ (left, right) => compareStrings(left.path, right.path))
  const receipt = {
    version: '1',
    kind: 'oscal-metaschema-typescript-generation',
    sourceLockSha256: input.lockSha256,
    selection: input.lock.releases.map(/** Projects the current entry as ({ tag: release.tag, sourceCommit: release.sourceCommit, metaschema: release.metaschema, models: release.schemas.map((schema) => schema.model) }). @param release Input for this callback. @returns Callback result for the stated operation. */ (release) => ({
      tag: release.tag,
      sourceCommit: release.sourceCommit,
      metaschema: release.metaschema,
      models: release.schemas.map(/** Projects the current entry as schema.model. @param schema Input for this callback. @returns Callback result for the stated operation. */ (schema) => schema.model)
    })),
    toolchain,
    artifacts: files.map(/** Projects the current entry as ({ path: file.path, sizeBytes: Buffer.byteLength(file.text), sha256: sha256(file.text) }). @param file Input for this callback. @returns Callback result for the stated operation. */ (file) => ({
      path: file.path,
      sizeBytes: Buffer.byteLength(file.text),
      sha256: sha256(file.text)
    }))
  }
  await mkdir(dirname(destination), { recursive: true })
  const stage = await mkdtemp(join(dirname(destination), '.oscal-metaschema-typescript-build-'))
  try {
    for (const file of [...files, { path: 'receipt.json', text: canonicalJson(receipt) }]) {
      await mkdir(dirname(join(stage, file.path)), { recursive: true })
      await writeFile(join(stage, file.path), file.text)
    }
    if (canonicalJson(toolchain) !== canonicalJson(await captureToolchain()))
      throw new Error(
        'Generator or dependency inputs changed during generation; no output was promoted.'
      )
    await rename(stage, destination)
  } finally {
    await rm(stage, { recursive: true, force: true })
  }
  return receipt
}

/** @returns {Promise<void>} Compile only explicitly locked sources and print one generation summary. */
async function main() {
  const { values } = parseArgs({
    options: {
      output: { type: 'string' },
      lock: { type: 'string' },
      'source-root': { type: 'string' }
    }
  })
  const receipt = await buildDistributions({
    root: values['source-root'] ? resolve(values['source-root']) : ROOT,
    output: values.output ? resolve(values.output) : join(ROOT, 'dist'),
    lockPath: values.lock ?? 'sources.lock.json'
  })
  process.stdout.write(
    canonicalJson({
      sourceLockSha256: receipt.sourceLockSha256,
      releases: receipt.selection.length,
      models: receipt.selection.reduce(/** Executes the supplied operation and propagates its result or failure to the caller. @param sum Input for this callback. @param release Input for this callback. @returns Callback result for the stated operation. */ (sum, release) => sum + release.models.length, 0),
      artifacts: receipt.artifacts.length
    })
  )
}

/** Imports expose the build function without starting generation or writing artifacts. */
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(/** Handles a rejected operation while preserving the caller's explicit failure behavior. @param error Input for this callback. @returns Callback result for the stated operation. */ (error) => {
    process.stderr.write(`${error.stack ?? error.message}\n`)
    process.exitCode = 1
  })
