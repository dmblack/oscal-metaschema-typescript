#!/usr/bin/env node
/** @file Acquires original NIST schemas, Metaschema modules/entities and pinned language resources into a new reviewed source pack. */
import { lstat, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { canonicalJson, sha256 } from '../src/sources.mjs'

/** Exact parent-library source lock establishes the traceable schema selection and original NIST byte identities. */
const ROOT = fileURLToPath(new URL('../', import.meta.url))
const BASE_COMMIT = '3564cebbe425d71706d89f11ef7cd0e8181db361'
const BASE_LOCK_SHA256 = '81079b02ca3139bdbb18ce7fcfe605b137a02a09fcd5f3760ecfd2829a61451f'
const OSCAL = 'https://github.com/usnistgov/OSCAL'
const FRAMEWORK = 'https://github.com/usnistgov/metaschema'
const STABLE = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/u

/**
 * Fetches only explicit HTTPS source locations with bounded retries; response bytes are never normalized.
 * @param {string} url Exact authoritative resource URL.
 * @returns {Promise<Buffer>} Original resource bytes.
 */
async function fetchBytes(url) {
  if (!url.startsWith('https://')) throw new Error(`HTTPS source required: ${url}`)
  const headers = { 'User-Agent': 'oscal-metaschema-typescript-acquisition' }
  if (url.startsWith('https://api.github.com/')) {
    headers.Accept = 'application/vnd.github+json'
    if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  }
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(30_000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      if (attempt === 2) throw error
    }
  }
  throw new Error(`Acquisition failed: ${url}`)
}

/**
 * Runs a bounded number of independent resource reads while preserving input order.
 * @template T,R
 * @param {T[]} items Explicit work inventory.
 * @param {(item:T)=>Promise<R>} action Resource acquisition operation.
 * @returns {Promise<R[]>} Results in their original deterministic order.
 */
async function mapResources(items, action) {
  const output = new Array(items.length)
  let cursor = 0
  await Promise.all(Array.from({ length: Math.min(8, items.length) },
    /** @returns {Promise<void>} Drains one acquisition worker without changing inventory ordering. */
    async () => {
      for (;;) {
        const index = cursor++
        if (index >= items.length) return
        output[index] = await action(items[index])
      }
    }
  ))
  return output
}

/**
 * Reads a complete immutable Git tree from its authoritative public repository.
 * @param {string} repository Canonical GitHub HTTPS repository.
 * @param {string} commit Exact 40-digit commit.
 * @returns {Promise<object[]>} Complete recursive source inventory.
 */
async function tree(repository, commit) {
  if (!/^[0-9a-f]{40}$/u.test(commit)) throw new Error('Full source commit required.')
  const api = repository.replace('https://github.com/', 'https://api.github.com/repos/')
  const result = JSON.parse(await fetchBytes(`${api}/git/trees/${commit}?recursive=1`))
  if (result.truncated || !Array.isArray(result.tree)) throw new Error('Incomplete upstream Git inventory.')
  return result.tree
}

/**
 * Downloads one immutable Git file, verifies its Git blob identity, and writes unchanged bytes.
 * @param {string} staging Owned source-pack staging directory.
 * @param {object} source Explicit repository, commit, upstreamPath, destination path and Git object.
 * @returns {Promise<object>} Exact locked content identity without source bytes.
 */
async function acquireGitFile(staging, source) {
  const url = `${source.repository.replace('https://github.com/', 'https://raw.githubusercontent.com/')}/${source.commit}/${source.upstreamPath}`
  const bytes = await fetchBytes(url)
  const { createHash } = await import('node:crypto')
  const gitHash = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
  if (source.gitBlobSha && source.gitBlobSha !== gitHash) throw new Error(`Git blob differs: ${url}`)
  await mkdir(dirname(join(staging, source.path)), { recursive: true })
  await writeFile(join(staging, source.path), bytes, { flag: 'wx' })
  return { ...source, gitBlobSha: gitHash, sha256: sha256(bytes), url }
}

/**
 * Requires both stable coverage and explicit exclusion decisions to match the reviewed parent snapshot.
 * @param {object[]} published Complete upstream release inventory.
 * @param {object} lock Pinned producer selection and exclusion reasons.
 * @returns {object[]} Stable upstream releases after all inventory decisions are verified.
 */
export function verifyPublishedSelection(published, lock) {
  const live = published.filter(
    /** @param {object} release Published release. @returns {boolean} Whether the upstream release is stable. */
    (release) => !release.draft && !release.prerelease && STABLE.test(release.tag_name)
  )
  const selected = lock.releases.map(
    /** @param {object} release Parent source selection. @returns {string} Exact upstream tag. */
    (release) => release.tag
  ).sort()
  if (canonicalJson(selected) !== canonicalJson(live.map(
    /** @param {object} release Live upstream release. @returns {string} Exact tag. */
    (release) => release.tag_name
  ).sort())) throw new Error('Stable NIST coverage changed; update the pinned parent source snapshot before acquisition.')
  const excluded = published.filter(
    /** @param {object} release Published upstream release. @returns {boolean} Whether the release is excluded from stable coverage. */
    (release) => release.draft || release.prerelease || !STABLE.test(release.tag_name)
  ).map(
    /** @param {object} release Excluded release. @returns {object} Exact tag and explicit upstream exclusion reason. */
    (release) => ({ tag: release.tag_name, reason: release.draft ? 'draft' : release.prerelease ? 'prerelease' : 'unsupported-tag' })
  ).sort(
    /** @param {object} a First exclusion. @param {object} b Second exclusion. @returns {number} Deterministic tag ordering. */
    (a, b) => a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0
  )
  if (canonicalJson(excluded) !== canonicalJson(lock.excluded))
    throw new Error('NIST exclusion inventory changed; update the pinned parent source snapshot before acquisition.')
  return live
}

/**
 * Acquires a complete new source pack, requiring live stable coverage to agree with the pinned parent snapshot.
 * @param {{output:string}} options New output root; existing inputs are never replaced.
 * @returns {Promise<object>} Complete deterministic lock after successful acquisition.
 */
export async function acquireSources({ output }) {
  const destination = resolve(output)
  if (await lstat(destination).catch(/** Handles a rejected operation while preserving the caller's explicit failure behavior. @param error Input for this callback. @returns Callback result for the stated operation. */ (error) => { if (error.code === 'ENOENT') return null; throw error }))
    throw new Error(`Acquisition destination already exists: ${destination}`)
  const baseUrl = `https://raw.githubusercontent.com/dmblack/oscal-typescript/${BASE_COMMIT}/sources.lock.json`
  const baseBytes = await fetchBytes(baseUrl)
  if (sha256(baseBytes) !== BASE_LOCK_SHA256) throw new Error('Pinned parent source lock differs.')
  const lock = JSON.parse(baseBytes)
  const published = []
  for (let page = 1; ; page += 1) {
    const rows = JSON.parse(await fetchBytes(`https://api.github.com/repos/usnistgov/OSCAL/releases?per_page=100&page=${page}`))
    if (!Array.isArray(rows)) throw new Error('Invalid NIST release inventory.')
    published.push(...rows)
    if (rows.length < 100) break
  }
  const live = verifyPublishedSelection(published, lock)
  lock.parentLibrary = { repository: 'https://github.com/dmblack/oscal-typescript', commit: BASE_COMMIT,
    sourceLockUrl: baseUrl, sourceLockSha256: BASE_LOCK_SHA256 }
  await mkdir(dirname(destination), { recursive: true })
  const staging = await mkdtemp(join(dirname(destination), '.enriched-source-'))
  const frameworkCache = new Map()
  const compilerCache = new Map()
  try {
    for (const release of lock.releases) {
      const sourceTree = await tree(OSCAL, release.sourceCommit)
      const inventory = sourceTree.filter(
        /** @param {object} entry Immutable Git entry. @returns {boolean} Whether it is a source module or included entity. */
        (entry) => entry.type === 'blob' && /^src\/metaschema\/.+\.(?:xml|ent)$/u.test(entry.path)
      ).sort(
        /** @param {object} left First source. @param {object} right Second source. @returns {number} Stable path ordering. */
        (left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0
      )
      release.moduleSources = await mapResources(inventory,
        /** @param {object} entry Pinned source tree entry. @returns {Promise<object>} Verified original XML or entity file. */
        (entry) => acquireGitFile(staging, { repository: OSCAL, commit: release.sourceCommit,
          upstreamPath: entry.path, path: `vendor/oscal/${release.tag}/${entry.path}`,
          gitBlobSha: entry.sha, kind: entry.path.endsWith('.ent') ? 'entity' : entry.path.startsWith('src/metaschema/examples/') ? 'example' : 'module' })
      )
      const compilerTree = await tree(release.metaschema.repository, release.metaschema.commit)
      release.compilerFiles = []
      if (release.metaschema.repository !== FRAMEWORK) {
        const commit = release.metaschema.commit
        if (!compilerCache.has(commit)) {
          const resources = compilerTree.filter(
            /** @param {object} entry Compiler source. @returns {boolean} Whether it supplies datatype aliases or XML/JSON datatype mapping tables and their notice. */
            (entry) => entry.type === 'blob' && ['LICENSE.md', 'src/common/datatypes.xsl', 'src/schema-gen/XSD/make-metaschema-xsd.xsl', 'src/schema-gen/JSON-schema/make-json-schema-metamap.xsl'].includes(entry.path)
          )
          compilerCache.set(commit, await mapResources(resources,
            /** @param {object} entry Pinned compiler resource. @returns {Promise<object>} Original mapping implementation or notice. */
            (entry) => acquireGitFile(staging, { repository: release.metaschema.repository, commit,
              upstreamPath: entry.path, path: `vendor/compiler/${commit}/${entry.path}`, gitBlobSha: entry.sha,
              kind: entry.path === 'LICENSE.md' ? 'notice' : 'compiler' })
          ))
        }
        release.compilerFiles = compilerCache.get(commit)
      }
      const frameworkCommit = release.metaschema.repository === FRAMEWORK ? release.metaschema.commit :
        compilerTree.find(
          /** @param {object} entry Compiler tree entry. @returns {boolean} Whether it pins the language framework. */
          (entry) => entry.path === 'support/metaschema' && entry.type === 'commit'
        )?.sha
      if (!frameworkCommit) throw new Error(`No pinned language framework: ${release.tag}`)
      if (!frameworkCache.has(frameworkCommit)) {
        const languageTree = await tree(FRAMEWORK, frameworkCommit)
        const resources = languageTree.filter(
          /** @param {object} entry Language framework source. @returns {boolean} Whether it defines grammar, datatypes or an original notice. */
          (entry) => entry.type === 'blob' && (entry.path === 'LICENSE.md' ||
            /^schema\/.+\.(?:xsd|json|sch)$/u.test(entry.path) || /^support\/xml\/.+\.(?:xsd|dtd)$/u.test(entry.path) ||
            /^toolchains\/xslt-M4\/(?:validate\/[^/]+\.(?:xsd|sch|xsl)|schema-gen\/(?:[^/]*datatype[^/]*|make-metaschema-xsd|make-json-schema-metamap)\.(?:json|xsd|xsl))$/u.test(entry.path))
        )
        if (!resources.some(
          /** @param {object} entry Framework source. @returns {boolean} Whether the authoritative language grammar is present. */
          (entry) => entry.path === 'schema/xml/metaschema.xsd' || entry.path === 'toolchains/xslt-M4/validate/metaschema.xsd'
        )) throw new Error(`Missing pinned Metaschema grammar: ${frameworkCommit}`)
        frameworkCache.set(frameworkCommit, await mapResources(resources,
          /** @param {object} entry Framework tree entry. @returns {Promise<object>} Exact grammar or datatype bytes. */
          (entry) => acquireGitFile(staging, { repository: FRAMEWORK, commit: frameworkCommit,
            upstreamPath: entry.path, path: `vendor/metaschema/${frameworkCommit}/${entry.path}`,
            gitBlobSha: entry.sha, kind: entry.path.endsWith('LICENSE.md') ? 'notice' :
              entry.path.endsWith('.json') && entry.path.includes('datatype') ? 'datatype-json' : 'language' })
        ))
      }
      release.framework = { repository: FRAMEWORK, commit: frameworkCommit, files: frameworkCache.get(frameworkCommit) }
      const liveRelease = live.find(
        /** @param {object} entry Published NIST release. @returns {boolean} Whether it matches this exact source release. */
        (entry) => entry.tag_name === release.tag
      )
      await mapResources([release.notice, ...release.schemas],
        /** @param {object} source Locked parent input. @returns {Promise<void>} Reacquires exactly the original NIST byte identity. */
        async (source) => {
          const bytes = await fetchBytes(source.url)
          if (sha256(bytes) !== source.sha256) throw new Error(`NIST source drift: ${source.url}`)
          if (source.assetName) {
            const asset = liveRelease.assets.find(
              /** @param {object} candidate Published asset. @returns {boolean} Whether this is the locked schema. */
              (candidate) => candidate.name === source.assetName
            )
            if (!asset || (asset.digest && asset.digest !== `sha256:${source.sha256}`))
              throw new Error(`Published schema identity differs: ${source.url}`)
          }
          await mkdir(dirname(join(staging, source.path)), { recursive: true })
          await writeFile(join(staging, source.path), bytes, { flag: 'wx' })
        }
      )
      process.stderr.write(`Acquired ${release.tag}: ${release.schemas.length} schemas, ${release.moduleSources.length} Metaschema sources.\n`)
    }
    await writeFile(join(staging, 'sources.lock.json'), canonicalJson(lock), { flag: 'wx' })
    await rename(staging, destination)
    return lock
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

/** @returns {Promise<void>} Acquires into an explicitly unused directory without mutating maintained source inputs. */
async function main() {
  const { values } = parseArgs({ options: { output: { type: 'string' } } })
  if (!values.output) throw new Error('Usage: npm run sources:acquire -- --output NEW_DIRECTORY')
  const lock = await acquireSources({ output: values.output })
  process.stdout.write(canonicalJson({ releases: lock.releases.length, parentLibrary: lock.parentLibrary }))
}

/** Library imports expose acquisition without network side effects. */
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(
    /** @param {Error} error Acquisition diagnostic. @returns {void} Reports a failed acquisition. */
    (error) => { process.stderr.write(`${error.stack ?? error.message}\n`); process.exitCode = 1 }
  )
