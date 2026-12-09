/** @file Verifies candidate preparation against the complete enrichment implementation inventory. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { captureToolchain } from '../scripts/build.mjs'
import { prepareRelease } from '../scripts/prepare-release.mjs'
import { canonicalJson, sha256 } from '../src/sources.mjs'
/** Maintained inputs establish the exact current source and toolchain expectations for fixture receipts. */
const root = fileURLToPath(new URL('../', import.meta.url))

/** @param {string} directory Owned fixture directory. @returns {Promise<object>} Minimal archive receipt fixture using every actual distribution identity. */
async function fixture(directory) {
  const project = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))
  const lockBytes = await readFile(join(root, 'sources.lock.json'))
  const lock = JSON.parse(lockBytes)
  const majors = new Set(lock.releases.map(
    /** @param {object} release Upstream release. @returns {string} OSCAL major. */
    (release) => release.tag.slice(1).split('.')[0]))
  const names = ['oscal-metaschema-typescript']
  for (const major of majors) names.push(`oscal-metaschema-typescript-v${major}`)
  for (const release of lock.releases) names.push(`oscal-metaschema-typescript-${release.tag}`)
  const generation = { version: '1', kind: 'oscal-metaschema-typescript-generation', sourceLockSha256: sha256(lockBytes), toolchain: await captureToolchain(), artifacts: [] }
  const artifacts = []
  await mkdir(join(directory, 'archives'))
  for (const name of names) {
    const path = `${name}-${project.version}.tgz`
    const bytes = Buffer.from(`Receipt protocol fixture for ${name}\n`)
    await writeFile(join(directory, 'archives', path), bytes)
    artifacts.push({ name, path, version: project.version, sha256: sha256(bytes), sizeBytes: bytes.length })
  }
  const archives = { version: '1', generationReceiptSha256: sha256(canonicalJson(generation)), toolchain: { packerSha256: sha256(await readFile(join(root, 'scripts/pack.mjs'))) }, artifacts }
  await writeFile(join(directory, 'receipt.json'), canonicalJson(generation))
  await writeFile(join(directory, 'archives/archives.json'), canonicalJson(archives))
  return { generation, archives, lock, project }
}

test('candidate preparation accepts the complete enrichment inventory and selects every exact release',
  /** @returns {Promise<void>} Exercises type contracts, compiler pin and documentation identities beyond the original generator layout. */
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'metaschema-release-'))
    try {
      const input = await fixture(directory)
      assert.ok(input.generation.toolchain.generator.some(
        /** @param {object} entry Captured implementation input. @returns {boolean} Whether the previously rejected type contract is captured. */
        (entry) => entry.path === 'types/generator.d.ts'))
      const plan = await prepareRelease({ output: directory, destination: join(directory, 'publication') })
      assert.equal(plan.releases.length, input.lock.releases.length + 1)
      assert.equal(plan.releases[0].tag, `rollup/${input.project.version}`)
      for (const release of input.lock.releases) assert.ok(plan.releases.some(
        /** @param {object} candidate Prepared candidate. @returns {boolean} Whether its tag names the exact upstream release and independent snapshot. */
        (candidate) => candidate.tag === `oscal/${release.tag}/${input.project.version}`))
    } finally { await rm(directory, { recursive: true, force: true }) }
  })

test('candidate preparation rejects a changed enrichment type contract identity',
  /** @returns {Promise<void>} Proves complete-toolchain equality remains enforced after extending the allowed implementation layout. */
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'metaschema-release-'))
    try {
      const input = await fixture(directory)
      input.generation.toolchain.generator.find(
        /** @param {object} entry Implementation input. @returns {boolean} Whether this is the public metadata contract. */
        (entry) => entry.path === 'types/metadata.d.ts').sha256 = '0'.repeat(64)
      const bytes = canonicalJson(input.generation)
      input.archives.generationReceiptSha256 = sha256(bytes)
      await writeFile(join(directory, 'receipt.json'), bytes)
      await writeFile(join(directory, 'archives/archives.json'), canonicalJson(input.archives))
      await assert.rejects(prepareRelease({ output: directory, destination: join(directory, 'publication') }), /generator or toolchain differs/u)
    } finally { await rm(directory, { recursive: true, force: true }) }
  })
