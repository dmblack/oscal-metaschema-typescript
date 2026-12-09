/** @file Audits complete real-source coverage, historical semantics, provenance and structural failures. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { loadSources, sha256 } from '../src/sources.mjs'
import { generateMetaschema, createModelMetadata } from '../src/metadata.mjs'
import { getXmlNode, getSourceFile, getSourceText, getDefinition } from '../src/runtime.mjs'
/** Frozen source inventory is verified once; each release graph is generated independently. */
const root = fileURLToPath(new URL('../', import.meta.url))
const input = await loadSources({ root })
const generator = { repository: 'https://example.invalid/generator', base: { repository: 'https://example.invalid/base', commit: 'a'.repeat(40) }, implementationSha256: 'b'.repeat(64), sourceLockSha256: input.lockSha256, dependencyLockSha256: 'c'.repeat(64), nodeVersion: process.version }
const graphs = new Map()

for (const release of input.enrichedReleases) test(`audits every source, semantic link and model in ${release.tag}`, /** Verifies audits every source, semantic link and model in ${release.tag}.  @returns Callback result for the stated operation. */ () => {
  const graph = generateMetaschema(release)
  graphs.set(release.tag, graph)
  assert.equal(graph.tag, release.tag)
  assert.equal(new Set(graph.nodes.map(/** Projects the current entry as node.id. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.id)).size, graph.nodes.length)
  assert.equal(new Set(graph.coverage.nodes.map(/** Projects the current entry as row.nodeId. @param row Input for this callback. @returns Callback result for the stated operation. */ (row) => row.nodeId)).size, graph.nodes.length)
  for (const source of graph.sources) assert.equal(sha256(source.text), source.sha256)
  for (const node of graph.nodes) {
    const source = getSourceFile(graph, node.source.sourceId)
    assert.ok(node.source.start >= 0 && node.source.end <= source.text.length && node.source.start <= node.source.end)
    for (const id of node.children ?? []) assert.ok(getXmlNode(graph, id))
    for (const id of node.inclusion) assert.equal(getXmlNode(graph, id).kind, 'entity-reference')
    if (node.kind === 'element') {
      assert.ok(getSourceText(graph, node.openSource).startsWith('<'))
      for (const attribute of node.attributes) assert.ok(getSourceText(graph, attribute.source).includes('='))
    }
  }
  const records = [...graph.definitions, ...graph.occurrences, ...graph.modelGroups, ...graph.constraints, ...graph.modules]
  const recordIds = new Set(records.map(/** Projects the current entry as record.id. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.id))
  for (const record of records) {
    assert.ok(getXmlNode(graph, record.nodeId))
    for (const fact of Object.values(record.attributes)) {
      assert.ok(getXmlNode(graph, fact.nodeId))
      assert.ok(getSourceText(graph, fact.source).length > 0)
    }
  }
  for (const occurrence of graph.occurrences) assert.equal(getDefinition(graph, occurrence.definitionId).kind, occurrence.kind)
  for (const group of graph.modelGroups) for (const id of group.children) assert.ok(recordIds.has(id))
  for (const reference of graph.references) for (const id of reference.targetIds) assert.ok(recordIds.has(id))
  for (const edge of graph.imports) {
    assert.ok(graph.modules.some(/** Tests the current entry against module.id === edge.sourceModuleId. @param module Input for this callback. @returns Callback result for the stated operation. */ (module) => module.id === edge.sourceModuleId))
    assert.ok(graph.modules.some(/** Tests the current entry against module.id === edge.targetModuleId. @param module Input for this callback. @returns Callback result for the stated operation. */ (module) => module.id === edge.targetModuleId))
  }
  assert.ok(graph.constraints.some(/** Tests the current entry against constraint.members.some((member) => getXmlNode(graph, member.nodeId).inclusion.length > 0). @param constraint Input for this callback. @returns Callback result for the stated operation. */ (constraint) => constraint.members.some(/** Tests the current entry against getXmlNode(graph, member.nodeId).inclusion.length > 0. @param member Input for this callback. @returns Callback result for the stated operation. */ (member) => getXmlNode(graph, member.nodeId).inclusion.length > 0)))
  assert.ok(graph.modelGroups.some(/** Tests the current entry against group.kind === 'choice'. @param group Input for this callback. @returns Callback result for the stated operation. */ (group) => group.kind === 'choice'))
  assert.ok(graph.datatypes.bindings.length > 0)
  assert.ok(graph.datatypes.mappingRules.length > 0)
  for (const binding of graph.datatypes.bindings) {
    for (const id of binding.xmlTypeNodeIds) assert.ok(getXmlNode(graph, id))
    if (binding.mappingNodeId) assert.ok(getXmlNode(graph, binding.mappingNodeId))
  }
  for (const schema of input.schemas.filter(/** Tests the current entry against schema.tag === release.tag. @param schema Input for this callback. @returns Callback result for the stated operation. */ (schema) => schema.tag === release.tag)) {
    const model = createModelMetadata(graph, schema, generator)
    assert.equal(model.graph, graph)
    assert.ok(model.rootDefinitionIds.length > 0)
    assert.ok(model.rootDefinitionIds.every(/** Tests the current entry against graph.definitions.some((definition) => definition.id === id). @param id Input for this callback. @returns Callback result for the stated operation. */ (id) => graph.definitions.some(/** Tests the current entry against definition.id === id. @param definition Input for this callback. @returns Callback result for the stated operation. */ (definition) => definition.id === id)))
  }
})

test('historical require constraints and modern deprecated datatype mappings retain their own semantics', /** Verifies historical require constraints and modern deprecated datatype mappings retain their own semantics.  @returns Callback result for the stated operation. */ () => {
  const oldest = graphs.get('v1.0.0')
  const newest = graphs.get('v1.2.3')
  assert.equal(oldest.definitions.length, 468)
  assert.equal(oldest.constraints.length, 280)
  assert.equal(oldest.constraints.filter(/** Tests the current entry against constraint.kind === 'require'. @param constraint Input for this callback. @returns Callback result for the stated operation. */ (constraint) => constraint.kind === 'require').length, 6)
  assert.ok(oldest.constraints.some(/** Tests the current entry against constraint.kind === 'require' && constraint.parentConstraintId !== null. @param constraint Input for this callback. @returns Callback result for the stated operation. */ (constraint) => constraint.kind === 'require' && constraint.parentConstraintId !== null))
  assert.equal(newest.definitions.length, 498)
  assert.equal(newest.constraints.length, 340)
  const alias = newest.datatypes.bindings.find(/** Tests the current entry against binding.name === 'dateTime'. @param binding Input for this callback. @returns Callback result for the stated operation. */ (binding) => binding.name === 'dateTime')
  assert.equal(alias.targetName, 'DateTimeDatatype')
  assert.equal(alias.preferredName, 'date-time')
  assert.ok(alias.xmlTypeNodeIds.length > 0 && alias.jsonTypeIds.length > 0)
  assert.ok(oldest.datatypes.jsonMappings.some(/** Tests the current entry against mapping.name === 'uuid' && JSON.stringify(mapping.schema).includes('-4['). @param mapping Input for this callback. @returns Callback result for the stated operation. */ (mapping) => mapping.name === 'uuid' && JSON.stringify(mapping.schema).includes('-4[')))
  assert.ok(newest.datatypes.jsonTypes.some(/** Tests the current entry against mapping.name === 'UUIDDatatype' && JSON.stringify(mapping.schema).includes('-[45]['). @param mapping Input for this callback. @returns Callback result for the stated operation. */ (mapping) => mapping.name === 'UUIDDatatype' && JSON.stringify(mapping.schema).includes('-[45][')))
  assert.ok(oldest.sources.some(/** Tests the current entry against source.kind === 'example'. @param source Input for this callback. @returns Callback result for the stated operation. */ (source) => source.kind === 'example'))
  assert.ok(!oldest.modules.some(/** Tests the current entry against getSourceFile(oldest, module.sourceId).kind === 'example'. @param module Input for this callback. @returns Callback result for the stated operation. */ (module) => getSourceFile(oldest, module.sourceId).kind === 'example'))
})

test('declared defaults, grammar defaults, properties and serialization maps keep determining provenance', /** Verifies declared defaults, grammar defaults, properties and serialization maps keep determining provenance.  @returns Callback result for the stated operation. */ () => {
  const graph = graphs.get('v1.2.3')
  const declaration = graph.definitions.find(/** Tests the current entry against definition.defaultValue. @param definition Input for this callback. @returns Callback result for the stated operation. */ (definition) => definition.defaultValue)
  assert.ok(declaration)
  assert.equal(declaration.defaultValue.origin, 'declared')
  const occurrence = graph.occurrences.find(/** Tests the current entry against occurrence.ref && occurrence.datatype?.origin === 'definition'. @param occurrence Input for this callback. @returns Callback result for the stated operation. */ (occurrence) => occurrence.ref && occurrence.datatype?.origin === 'definition')
  assert.ok(occurrence)
  assert.equal(occurrence.datatype.value, getDefinition(graph, occurrence.definitionId).datatype.value)
  const cardinality = graph.occurrences.find(/** Tests the current entry against occurrence.cardinality.min?.origin === 'grammar-default'. @param occurrence Input for this callback. @returns Callback result for the stated operation. */ (occurrence) => occurrence.cardinality.min?.origin === 'grammar-default')
  assert.equal(cardinality.cardinality.min.value, '0')
  assert.ok(getSourceFile(graph, cardinality.cardinality.min.source.sourceId).upstreamPath.endsWith('metaschema.xsd'))
  const property = graph.definitions.flatMap(/** Projects the current entry as definition.properties. @param definition Input for this callback. @returns Callback result for the stated operation. */ (definition) => definition.properties).find(/** Tests the current entry against property.namespace?.origin === 'grammar-default'. @param property Input for this callback. @returns Callback result for the stated operation. */ (property) => property.namespace?.origin === 'grammar-default')
  assert.equal(property.namespace.value, 'http://csrc.nist.gov/ns/oscal/metaschema/1.0')
  assert.ok(graph.occurrences.some(/** Tests the current entry against occurrence.mappings.some((mapping) => mapping.kind === 'group-as' && mapping.attributes['in-json']). @param occurrence Input for this callback. @returns Callback result for the stated operation. */ (occurrence) => occurrence.mappings.some(/** Tests the current entry against mapping.kind === 'group-as' && mapping.attributes['in-json']. @param mapping Input for this callback. @returns Callback result for the stated operation. */ (mapping) => mapping.kind === 'group-as' && mapping.attributes['in-json'])))
})

/** @param {(file:object)=>void} change Explicit synthetic mutation. @returns {object} Release copy with refreshed declared hashes for parser-level negative checks. */
function changedRelease(change) {
  const release = structuredClone(input.enrichedReleases[0])
  for (const file of release.files) { change(file); file.sha256 = sha256(file.text) }
  return release
}

test('missing imports and dangling definition references reject generation', /** Verifies missing imports and dangling definition references reject generation.  @returns Callback result for the stated operation. */ () => {
  const badImport = changedRelease(/** Executes the supplied operation and propagates its result or failure to the caller. @param file Input for this callback. @returns Callback result for the stated operation. */ (file) => { if (file.upstreamPath === 'src/metaschema/oscal_catalog_metaschema.xml') file.text = file.text.replace(/<import href="[^"]+"/u, '<import href="absent.xml"') })
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => generateMetaschema(badImport), /import is not locked/u)
  const badReference = changedRelease(/** Executes the supplied operation and propagates its result or failure to the caller. @param file Input for this callback. @returns Callback result for the stated operation. */ (file) => { if (file.upstreamPath === 'src/metaschema/oscal_catalog_metaschema.xml') file.text = file.text.replace(/<assembly ref="[^"]+"/u, '<assembly ref="missing-definition"') })
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => generateMetaschema(badReference), /Unresolved assembly reference/u)
})

test('unknown core constructs reject generation while examples remain opaque', /** Verifies unknown core constructs reject generation while examples remain opaque.  @returns Callback result for the stated operation. */ () => {
  const unknown = changedRelease(/** Executes the supplied operation and propagates its result or failure to the caller. @param file Input for this callback. @returns Callback result for the stated operation. */ (file) => { if (file.upstreamPath === 'src/metaschema/oscal_catalog_metaschema.xml') file.text = file.text.replace('</METASCHEMA>', '<future-feature/></METASCHEMA>') })
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => generateMetaschema(unknown), /grammar content does not match|Unsupported core/u)
  const opaque = changedRelease(/** Adds namespaced and unqualified extension content inside opaque documentation. @param file Original source fixture. @returns No value. */ (file) => { if (file.upstreamPath === 'src/metaschema/oscal_catalog_metaschema.xml') file.text = file.text.replace('<description>', '<description><future-feature/><__proto__ xmlns="">kept</__proto__>') })
  const graph = generateMetaschema(opaque)
  assert.equal(graph.definitions.length, graphs.get('v1.2.3').definitions.length)
  assert.equal(graph.constraints.length, graphs.get('v1.2.3').constraints.length)
  assert.ok(graph.nodes.some(/** Tests the current entry against node.kind === 'element' && node.localName === 'future-feature'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'element' && node.localName === 'future-feature'))
  assert.ok(Object.hasOwn(graph.coverage.elements, '__proto__'))
  assert.equal(JSON.parse(JSON.stringify(graph.coverage.elements)).__proto__.name, '__proto__')
})

/** @param {string} name Exact module basename. @param {string} body Production Metaschema module content. @returns {object} Minimal source with a verified original-byte identity. */
function moduleSource(name, body) {
  const text = `<METASCHEMA xmlns="http://csrc.nist.gov/ns/oscal/metaschema/1.0"><schema-name>${name}</schema-name><schema-version>1.2.3</schema-version><short-name>${name}</short-name><namespace>urn:fixture</namespace><json-base-uri>https://example.invalid/fixture</json-base-uri>${body}</METASCHEMA>`
  return { kind: 'module', text, sha256: sha256(text), repository: 'https://github.com/usnistgov/OSCAL', commit: 'a'.repeat(40), upstreamPath: `src/metaschema/${name}.xml`, url: `https://example.invalid/${name}.xml` }
}
/** @param {object[]} modules Explicit fixture modules. @returns {object} Source-backed graph using the actual release's pinned language resources. */
function moduleGraph(modules) {
  return generateMetaschema({ ...input.enrichedReleases[0], files: [...input.enrichedReleases[0].files.filter(/** Tests the current entry against !['module', 'entity', 'example'].includes(file.kind). @param file Input for this callback. @returns Callback result for the stated operation. */ (file) => !['module', 'entity', 'example'].includes(file.kind)), ...modules] })
}

test('ordered imports shadow earlier imports, while references keep their defining module context', /** Verifies ordered imports shadow earlier imports, while references keep their defining module context.  @returns Callback result for the stated operation. */ () => {
  const first = moduleSource('first', '<define-assembly name="first-owner"><flag ref="shared"/></define-assembly><define-flag name="shared" default="first"/>')
  const second = moduleSource('second', '<define-flag name="shared" default="second"/>')
  const importing = moduleSource('importer', '<import href="first.xml"/><import href="second.xml"/><define-assembly name="root"><root-name>root</root-name><flag ref="shared"/></define-assembly>')
  const graph = moduleGraph([first, second, importing])
  const targets = graph.occurrences.filter(/** Tests the current entry against occurrence.ref === 'shared'. @param occurrence Input for this callback. @returns Callback result for the stated operation. */ (occurrence) => occurrence.ref === 'shared').map(/** Projects the current entry as [getDefinition(graph, occurrence.ownerDefinitionId).name, getDefinition(graph, occurrence.definitionId).defaultValue.value]. @param occurrence Input for this callback. @returns Callback result for the stated operation. */ (occurrence) => [getDefinition(graph, occurrence.ownerDefinitionId).name, getDefinition(graph, occurrence.definitionId).defaultValue.value])
  assert.deepEqual(targets, [['first-owner', 'first'], ['root', 'second']])
  const own = moduleGraph([first, second, moduleSource('importer', '<import href="first.xml"/><import href="second.xml"/><define-assembly name="root"><root-name>root</root-name><flag ref="shared"/></define-assembly><define-flag name="shared" default="own"/>')])
  const rootOccurrence = own.occurrences.find(/** Tests the current entry against getDefinition(own, occurrence.ownerDefinitionId).name === 'root'. @param occurrence Input for this callback. @returns Callback result for the stated operation. */ (occurrence) => getDefinition(own, occurrence.ownerDefinitionId).name === 'root')
  assert.equal(getDefinition(own, rootOccurrence.definitionId).defaultValue.value, 'own')
})

test('module-local and inline definitions are retained without becoming imported named definitions', /** Verifies module-local and inline definitions are retained without becoming imported named definitions.  @returns Callback result for the stated operation. */ () => {
  const library = moduleSource('library', '<define-assembly name="container"><model><define-field name="inline"/></model></define-assembly><define-flag name="private" scope="local"/>')
  const importer = moduleSource('importer', '<import href="library.xml"/><define-assembly name="root"><flag ref="private"/></define-assembly>')
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => moduleGraph([library, importer]), /Unresolved flag reference: private/u)
  const inline = moduleSource('importer', '<import href="library.xml"/><define-assembly name="root"><model><field ref="inline"/></model></define-assembly>')
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => moduleGraph([library, inline]), /Unresolved field reference: inline/u)
  const graph = moduleGraph([library])
  assert.ok(graph.definitions.some(/** Tests the current entry against definition.scope === 'inline'. @param definition Input for this callback. @returns Callback result for the stated operation. */ (definition) => definition.scope === 'inline'))
  assert.ok(!graph.modules[0].exportedDefinitionIds.some(/** Tests the current entry against getDefinition(graph, id).name === 'private'. @param id Input for this callback. @returns Callback result for the stated operation. */ (id) => getDefinition(graph, id).name === 'private'))
})

test('duplicate module declarations and import cycles fail even when definitions are unused', /** Verifies duplicate module declarations and import cycles fail even when definitions are unused.  @returns Callback result for the stated operation. */ () => {
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => moduleGraph([moduleSource('duplicate', '<define-flag name="same"/><define-flag name="same"/>')]), /Duplicate module definition/u)
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => moduleGraph([moduleSource('first', '<import href="second.xml"/>'), moduleSource('second', '<import href="first.xml"/>')]), /Cyclic module imports/u)
})
