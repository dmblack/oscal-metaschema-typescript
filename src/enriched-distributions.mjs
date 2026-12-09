/** @file Packages exact document declarations with shared, source-complete runtime Metaschema graphs. */
import { createDistributionFiles, distributionIdentity } from './distributions.mjs'
import { canonicalJson, sha256 } from './sources.mjs'

/**
 * Extends the reviewed declaration packaging with dependency-free, graph-sharing runtime exports.
 * Graph modules parse a quoted JSON string so keys such as __proto__ retain JSON semantics.
 * @param {object} options Verified declarations, model views, graphs, original schemas, type contract and runtime helpers.
 * @returns {Array<{path:string,text:string}>} Complete deterministic package file inventory.
 */
export function createEnrichedDistributionFiles(options) {
  const declarations = options.declarations.map(/** Projects each input entry into the source-linked output representation. @param row Input for this callback. @returns Callback result for the stated operation. */ (row) => {
    const declaration = `${row.declaration}\n/** Complete source-linked Metaschema metadata for this exact model. */\nexport declare const metadata: import('../metadata.js').ModelMetadata;\n`
    return { ...row, declaration, declarationSha256: sha256(declaration) }
  })
  const files = new Map(createDistributionFiles({ ...options, declarations }).map(/** Projects the current entry as [file.path, file.text]. @param file Input for this callback. @returns Callback result for the stated operation. */ (file) => [file.path, file.text]))
  const packages = [...files.keys()].filter(/** Tests the current entry against path.endsWith('/package.json'). @param path Input for this callback. @returns Callback result for the stated operation. */ (path) => path.endsWith('/package.json'))
  /** @param {string} path Package-relative output path. @param {string} text Exact artifact bytes as UTF-8. @returns {void} Adds one new output without hiding duplicate paths. */
  function add(path, text) { if (files.has(path)) throw new Error(`Duplicate enriched artifact: ${path}`); files.set(path, text) }
  for (const packagePath of packages) {
    const directory = packagePath.split('/')[0]
    const identity = distributionIdentity(directory)
    const project = JSON.parse(files.get(packagePath))
    const manifestPath = `${directory}/manifest.json`
    const manifest = JSON.parse(files.get(manifestPath))
    const selectedTags = manifest.releases.map(/** Projects the current entry as release.tag. @param release Input for this callback. @returns Callback result for the stated operation. */ (release) => release.tag)
    project.description = `${project.description} Complete source-linked Metaschema metadata included.`
    project.exports['.'].import = './index.js'
    project.exports['./metadata'] = { types: './metadata.d.ts', import: './runtime.js' }
    project.exports['./sources.lock.json'] = './sources.lock.json'
    project.files.push('index.js', 'runtime.js', 'metadata.d.ts', 'sources.lock.json')
    project.files.push('README.md', 'docs/')
    for (const [path, text] of options.documentation) add(`${directory}/${path}`, text)
    project.repository = { type: 'git', url: 'git+https://github.com/dmblack/oscal-metaschema-typescript.git' }
    files.set(`${directory}/index.d.ts`, `${files.get(`${directory}/index.d.ts`)}\n/** Source graph types and dependency-free navigation helpers. */\nexport * from './metadata.js';\n/** Metadata representation version, independent of OSCAL release versions. */\nexport declare const metadataFormatVersion: '1';\n`)
    add(`${directory}/index.js`, "/** @file Lightweight metadata navigation exports; release graphs load only through exact-version paths. */\nexport * from './runtime.js';\n/** Public graph format version. */\nexport const metadataFormatVersion = '1';\n")
    add(`${directory}/metadata.d.ts`, options.metadataTypes)
    add(`${directory}/runtime.js`, options.runtime)
    const selectedReleases = options.lock.releases.filter(/** Tests the current entry against selectedTags.includes(release.tag). @param release Input for this callback. @returns Callback result for the stated operation. */ (release) => selectedTags.includes(release.tag))
    add(`${directory}/sources.lock.json`, canonicalJson({ ...options.lock, releases: selectedReleases }))
    const frameworkNotices = new Map()
    manifest.formatVersion = '1'
    manifest.kind = 'oscal-metaschema-typescript'
    manifest.graphs = []
    for (const tag of selectedTags) {
      const graph = options.graphs.get(tag)
      if (!graph) throw new Error(`Missing release metadata graph: ${tag}`)
      const serialized = JSON.stringify(graph)
      const graphText = `/** @file Complete source-linked Metaschema graph for OSCAL ${tag}; shared across this package's model modules. */\n/** Parsed JSON retains every original key without object-literal prototype semantics. */\nexport const graph = JSON.parse(${JSON.stringify(serialized)});\n`
      add(`${directory}/${tag}/metaschema.js`, graphText)
      add(`${directory}/${tag}/metaschema.d.ts`, `/** Complete OSCAL ${tag} metadata graph. */\nexport declare const graph: import('../metadata.js').MetaschemaGraph;\n`)
      project.exports[`./${tag}/metaschema`] = { types: `./${tag}/metaschema.d.ts`, import: `./${tag}/metaschema.js` }
      manifest.graphs.push({ tag, path: `${tag}/metaschema.js`, sha256: sha256(graphText), counts: graph.coverage.counts })
      for (const source of graph.sources.filter(/** Tests the current entry against source.kind === 'notice'. @param source Input for this callback. @returns Callback result for the stated operation. */ (source) => source.kind === 'notice')) frameworkNotices.set(`${source.commit}.LICENSE.md`, source.text)
      const releaseEntry = manifest.releases.find(/** Tests the current entry against entry.tag === tag. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.tag === tag)
      project.exports[`./${tag}`].import = `./${tag}/index.js`
      const inventory = { tag, models: releaseEntry.models }
      add(`${directory}/${tag}/index.js`, `/** @file Lightweight model inventory for OSCAL ${tag}. */\nexport const tag = ${JSON.stringify(tag)};\n/** Exact model subpaths available in this release. */\nexport const models = ${JSON.stringify(inventory.models)};\n`)
      files.set(`${directory}/${tag}/index.d.ts`, `${files.get(`${directory}/${tag}/index.d.ts`)}\n/** Exact OSCAL release tag. */\nexport declare const tag: ${JSON.stringify(tag)};\n/** Exact published model keys. */\nexport declare const models: readonly string[];\n`)
      for (const row of manifest.declarations.filter(/** Tests the current entry against row.tag === tag. @param row Input for this callback. @returns Callback result for the stated operation. */ (row) => row.tag === tag)) {
        const model = options.models.get(`${tag}/${row.model}`)
        if (!model) throw new Error(`Missing model metadata: ${tag}/${row.model}`)
        const { graph: sharedGraph, ...view } = model
        const runtimePath = `${tag}/${row.model}.js`
        project.exports[`./${tag}/${row.model}`].import = `./${runtimePath}`
        add(`${directory}/${runtimePath}`, `/** @file Exact OSCAL ${tag}/${row.model} source-linked metadata view. */\nimport { graph } from './metaschema.js';\n/** Model entry point and provenance share the complete release graph. */\nexport const metadata = { ...JSON.parse(${JSON.stringify(JSON.stringify(view))}), graph };\n`)
        const schema = options.schemas.find(/** Tests the current entry against source.tag === tag && source.model === row.model. @param source Input for this callback. @returns Callback result for the stated operation. */ (source) => source.tag === tag && source.model === row.model)
        const schemaPath = `${tag}/${row.model}.schema.json`
        add(`${directory}/${schemaPath}`, schema.schemaText)
        project.exports[`./${tag}/${row.model}.schema.json`] = `./${schemaPath}`
        row.metadataPath = runtimePath
        row.schemaPath = schemaPath
      }
    }
    for (const [name, notice] of frameworkNotices) add(`${directory}/notices/metaschema-${name}`, notice)
    files.set(`${directory}/NOTICE`, options.noticeText)
    files.set(packagePath, canonicalJson(project))
    files.set(manifestPath, canonicalJson(manifest))
    if (!identity) throw new Error('Unexpected distribution directory')
  }
  return [...files].map(/** Projects the current entry as ({ path, text }). @param input0 Input for this callback. @returns Callback result for the stated operation. */ ([path, text]) => ({ path, text })).sort(/** Compares two entries to establish deterministic output ordering. @param a Input for this callback. @param b Input for this callback. @returns Callback result for the stated operation. */ (a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
}
