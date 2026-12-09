/** @file Projects complete pinned OSCAL Metaschema XML into source-linked, typed semantic records. */
import { posix } from 'node:path'
import { parseXmlSources } from './xml.mjs'
import { compileGrammar } from './grammar.mjs'
import { enrichDatatypeMappings } from './datatypes.mjs'
import { attr, descendants, elements, expandedName, nodeIndex, textContent } from './tree.mjs'
/** Core constructs are explicit so newly encountered language features cannot disappear silently. */
const META = 'http://csrc.nist.gov/ns/oscal/metaschema/1.0'
const XS = 'http://www.w3.org/2001/XMLSchema'
const CONSTRAINTS = new Set(['allowed-values', 'expect', 'has-cardinality', 'index', 'index-has-key', 'is-unique', 'matches', 'require'])
const DOCUMENTATION = new Map([['formal-name', 'formalNames'], ['description', 'descriptions'], ['remarks', 'remarks'], ['example', 'examples']])
const MAPPINGS = new Set(['root-name', 'use-name', 'group-as', 'json-key', 'json-value-key', 'json-value-key-flag'])
const GROUPS = new Set(['model', 'choice', 'sequence', 'any'])
const KNOWN = new Set(['METASCHEMA', 'schema-name', 'schema-version', 'short-name', 'namespace', 'json-base-uri', 'import', 'define-assembly', 'define-field', 'define-flag', 'assembly', 'field', 'flag', 'prop', 'constraint', 'enum', 'key-field', 'message', ...CONSTRAINTS, ...DOCUMENTATION.keys(), ...MAPPINGS, ...GROUPS])

/**
 * Generates one release graph without network access, changing source bytes, evaluating constraints,
 * or discarding unreachable definitions. Imports and structural references must resolve completely.
 * @param {{tag:string,files:object[],sourceCommit:string,compiler:object,framework:object}} release Verified locked release.
 * @returns {object} Complete release graph with an independently auditable coverage inventory.
 */
export function generateMetaschema(release) {
  const xml = parseXmlSources(release.files)
  const index = nodeIndex(xml)
  const sources = new Map(xml.sources.map(/** Projects the current entry as [source.id, source]. @param source Input for this callback. @returns Callback result for the stated operation. */ (source) => [source.id, source]))
  const grammar = compileGrammar(xml)
  const graph = { formatVersion: '1', tag: release.tag, ...xml, modules: [], definitions: [], occurrences: [], modelGroups: [],
    constraints: [], constraintSets: [], imports: [], references: [], datatypes: { declarations: [], xmlTypes: [], jsonTypes: [] }, grammar: { entries: [] },
    coverage: { counts: {}, elements: Object.create(null), attributes: Object.create(null), nodes: [] } }
  const semanticByNode = new Map()
  const factsByNode = grammar.applications
  const moduleByPath = new Map()
  const definitionsById = new Map()
  const parentByNode = new Map()
  const recordsById = new Map()

  /** @param {object} node Element. @returns {object} Declared attributes and exact context-selected grammar defaults. */
  function facts(node) {
    const applied = factsByNode.get(node.id)
    if (applied) return applied.attributes
    return Object.fromEntries(node.attributes.filter(/** Tests the current entry against item.namespaceURI !== 'http://www.w3.org/2000/xmlns/'. @param item Input for this callback. @returns Callback result for the stated operation. */ (item) => item.namespaceURI !== 'http://www.w3.org/2000/xmlns/').map(/** Projects the current entry as [expandedName(item), { value: item.value, origin: 'declared', source: item.source, nodeId: node.id }]. @param item Input for this callback. @returns Callback result for the stated operation. */ (item) =>
      [expandedName(item), { value: item.value, origin: 'declared', source: item.source, nodeId: node.id }]))
  }
  /** @param {object} node Element. @param {string} moduleId Owning module. @param {string|null} ownerDefinitionId Lexical definition. @param {string} prefix Record category. @returns {object} Complete shared semantic fields. */
  function common(node, moduleId, ownerDefinitionId, prefix) {
    const documentation = { formalNames: [], descriptions: [], remarks: [], examples: [] }
    const properties = []
    const mappings = []
    for (const child of elements(index, node)) {
      if (DOCUMENTATION.has(child.localName)) documentation[DOCUMENTATION.get(child.localName)].push(child.id)
      if (child.namespaceURI === META && child.localName === 'prop') {
        const attributes = facts(child)
        properties.push({ nodeId: child.id, name: attributes.name ?? null, namespace: attributes.namespace ?? null, value: attributes.value ?? null, attributes })
      }
      if (child.namespaceURI === META && MAPPINGS.has(child.localName)) mappings.push({ kind: child.localName, nodeId: child.id, value: textContent(index, child), attributes: facts(child) })
    }
    const record = { id: `${prefix}:${node.id}`, nodeId: node.id, moduleId, ownerDefinitionId,
      attributes: facts(node), grammarRuleNodeId: factsByNode.get(node.id)?.ruleNodeId ?? null, documentation, properties, mappings }
    if (!semanticByNode.has(node.id)) semanticByNode.set(node.id, [])
    semanticByNode.get(node.id).push(record.id)
    recordsById.set(record.id, record)
    return record
  }
  /** @param {object} node Subtree root. @returns {void} Records lexical containment through transparent entity expansions. */
  function parents(node) { for (const child of elements(index, node)) { parentByNode.set(child.id, node.id); parents(child) } }

  /** All production modules are interpreted; historical worked examples remain retained source documents. */
  for (const document of xml.documents) {
    const source = sources.get(document.sourceId)
    if (source.kind !== 'module') continue
    const root = elements(index, { children: document.roots })[0]
    if (root?.namespaceURI !== META || root.localName !== 'METASCHEMA') throw new Error(`Unsupported module root: ${source.upstreamPath}`)
    grammar.apply(root)
    parents(root)
    const module = common(root, `module:${root.id}`, null, 'module')
    const scalar = /** Computes scalar while retaining the determining source information. @param name Input for this callback. @returns Callback result for the stated operation. */ (name) => { const child = elements(index, root).find(/** Tests the current entry against item.namespaceURI === META && item.localName === name. @param item Input for this callback. @returns Callback result for the stated operation. */ (item) => item.namespaceURI === META && item.localName === name); return child ? { value: textContent(index, child), nodeId: child.id, source: child.source } : null }
    Object.assign(module, { sourceId: source.id, name: scalar('schema-name'), version: scalar('schema-version'), shortName: scalar('short-name'),
      namespace: scalar('namespace'), jsonBaseUri: scalar('json-base-uri'), importIds: [], definitionIds: [], rootDefinitionIds: [] })
    if (!module.namespace || !module.shortName) throw new Error(`Incomplete module identity: ${source.upstreamPath}`)
    graph.modules.push(module)
    moduleByPath.set(source.upstreamPath, module)
  }
  /** Resolve imports by full normalized paths within the same pinned OSCAL source commit. */
  for (const module of graph.modules) {
    const source = sources.get(module.sourceId)
    const root = index.get(module.nodeId)
    for (const node of elements(index, root).filter(/** Tests the current entry against child.localName === 'import' && child.namespaceURI === META. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.localName === 'import' && child.namespaceURI === META)) {
      const href = attr(node, 'href')
      if (!href || /^[a-z][a-z0-9+.-]*:/iu.test(href) || href.startsWith('/') || href.includes('\\')) throw new Error(`Unsupported module import: ${href}`)
      const path = posix.normalize(posix.join(posix.dirname(source.upstreamPath), href))
      const target = moduleByPath.get(path)
      if (!target) throw new Error(`Module import is not locked: ${source.upstreamPath} -> ${href}`)
      const edge = { id: `import:${node.id}`, sourceModuleId: module.id, targetModuleId: target.id, href, nodeId: node.id, attributes: facts(node) }
      graph.imports.push(edge)
      semanticByNode.set(node.id, [edge.id])
      module.importIds.push(edge.id)
    }
  }
  const modulesById = new Map(graph.modules.map(/** Projects the current entry as [module.id, module]. @param module Input for this callback. @returns Callback result for the stated operation. */ (module) => [module.id, module]))
  /** @param {string} moduleId Entry module. @param {string[]} active Import ancestry. @param {Set<string>} seen Visited modules. @returns {string[]} Deterministic, complete import closure. */
  function closure(moduleId, active = [], seen = new Set()) {
    if (active.includes(moduleId)) throw new Error(`Cyclic module imports: ${[...active, moduleId].join(' -> ')}`)
    if (seen.has(moduleId)) return []
    seen.add(moduleId)
    const next = graph.imports.filter(/** Tests the current entry against edge.sourceModuleId === moduleId. @param edge Input for this callback. @returns Callback result for the stated operation. */ (edge) => edge.sourceModuleId === moduleId)
    return [moduleId, ...next.flatMap(/** Projects the current entry as closure(edge.targetModuleId, [...active, moduleId], seen). @param edge Input for this callback. @returns Callback result for the stated operation. */ (edge) => closure(edge.targetModuleId, [...active, moduleId], seen))]
  }
  for (const module of graph.modules) module.moduleIds = closure(module.id)

  /** @param {object} attributes Effective attribute facts. @returns {object} Independent cardinality facts without numeric coercion or guessed values. */
  function cardinality(attributes) { return { min: attributes['min-occurs'] ?? null, max: attributes['max-occurs'] ?? null } }
  /**
   * Projects definitions, occurrences, nested model composition and complete constraint payloads.
   * Documentation and examples are retained whole and cannot accidentally introduce definitions.
   * @param {object} node Element occurrence.
   * @param {object} module Containing production module.
   * @param {object|null} owner Lexical definition.
   * @param {object|null} group Enclosing model group.
   * @param {object|null} constraint Enclosing constraint.
   * @returns {void} Appends source-ordered semantic records.
   */
  function visit(node, module, owner = null, group = null, constraint = null) {
    if (node.namespaceURI !== META) return
    if (!KNOWN.has(node.localName)) throw new Error(`Unsupported core Metaschema construct: ${node.localName} at ${sources.get(node.source.sourceId).upstreamPath}:${node.source.start}`)
    if (DOCUMENTATION.has(node.localName) || ['message', 'enum'].includes(node.localName)) return
    let nextOwner = owner, nextGroup = group, nextConstraint = constraint
    if (node.localName.startsWith('define-')) {
      const definition = common(node, module.id, owner?.id ?? null, 'definition')
      const kind = node.localName.slice(7)
      const name = attr(node, 'name')
      if (!name) throw new Error(`Unnamed ${node.localName}: ${node.id}`)
      Object.assign(definition, { kind, name, scope: owner ? 'inline' : definition.attributes.scope?.value ?? null,
        datatype: definition.attributes['as-type'] ?? null, defaultValue: definition.attributes.default ?? null,
        cardinality: cardinality(definition.attributes), modelGroupId: null, flagIds: [], constraintIds: [], constraintSetIds: [] })
      graph.definitions.push(definition)
      definitionsById.set(definition.id, definition)
      module.definitionIds.push(definition.id)
      nextOwner = definition
      nextGroup = null
      nextConstraint = null
      if (owner) {
        const occurrence = common(node, module.id, owner.id, 'occurrence')
        Object.assign(occurrence, { kind, name, ref: null, definitionId: definition.id, datatype: definition.datatype, defaultValue: definition.defaultValue, cardinality: definition.cardinality })
        graph.occurrences.push(occurrence)
        if (kind === 'flag') owner.flagIds.push(occurrence.id)
        else if (group) group.children.push(occurrence.id)
        else throw new Error(`Inline model member has no containing group: ${node.id}`)
      }
      if (definition.mappings.some(/** Tests the current entry against mapping.kind === 'root-name'. @param mapping Input for this callback. @returns Callback result for the stated operation. */ (mapping) => mapping.kind === 'root-name')) module.rootDefinitionIds.push(definition.id)
    } else if (['assembly', 'field', 'flag'].includes(node.localName)) {
      if (!owner) throw new Error(`Member outside a definition: ${node.id}`)
      const occurrence = common(node, module.id, owner.id, 'occurrence')
      const ref = attr(node, 'ref')
      if (!ref) throw new Error(`Unreferenced model member: ${node.id}`)
      Object.assign(occurrence, { kind: node.localName, ...(attr(node, 'name') !== undefined ? { name: attr(node, 'name') } : {}),
        ref, definitionId: null, datatype: null, defaultValue: null, cardinality: cardinality(occurrence.attributes) })
      graph.occurrences.push(occurrence)
      if (occurrence.kind === 'flag') owner.flagIds.push(occurrence.id)
      else if (group) group.children.push(occurrence.id)
      else throw new Error(`Model member has no group: ${node.id}`)
    } else if (GROUPS.has(node.localName)) {
      if (!owner) throw new Error(`Model group outside definition: ${node.id}`)
      const modelGroup = common(node, module.id, owner.id, 'group')
      Object.assign(modelGroup, { kind: node.localName, children: [], cardinality: cardinality(modelGroup.attributes) })
      graph.modelGroups.push(modelGroup)
      if (group) group.children.push(modelGroup.id)
      else if (owner.modelGroupId) throw new Error(`Multiple root groups: ${owner.id}`)
      else owner.modelGroupId = modelGroup.id
      nextGroup = modelGroup
    } else if (node.localName === 'constraint') {
      const set = common(node, module.id, owner?.id ?? null, 'constraint-set')
      Object.assign(set, { ownerRecordId: semanticByNode.get(parentByNode.get(node.id))?.[0] ?? module.id, constraintIds: [] })
      graph.constraintSets.push(set)
      owner?.constraintSetIds.push(set.id)
    } else if (CONSTRAINTS.has(node.localName)) {
      const record = common(node, module.id, owner?.id ?? null, 'constraint')
      let parentId = parentByNode.get(node.id)
      while (parentId && index.get(parentId).localName !== 'constraint') parentId = parentByNode.get(parentId)
      const set = graph.constraintSets.find(/** Tests the current entry against record.nodeId === parentId. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.nodeId === parentId)
      if (!set) throw new Error(`Constraint has no containing set: ${node.id}`)
      Object.assign(record, { kind: node.localName, parentConstraintId: constraint?.id ?? null,
        constraintSetId: set.id,
        children: [...node.children], namespaceContext: node.namespaceContext,
        members: elements(index, node).filter(/** Tests the current entry against !DOCUMENTATION.has(child.localName). @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => !DOCUMENTATION.has(child.localName)).map(/** Projects the current entry as ({ kind: child.localName, nodeId: child.id, attributes: facts(child), children: [...child.children], text: textContent(index, child) }). @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => ({ kind: child.localName, nodeId: child.id, attributes: facts(child), children: [...child.children], text: textContent(index, child) })),
        expressions: [] })
      for (const expressionNode of [node, ...descendants(index, node)]) {
        for (const [name, value] of Object.entries(facts(expressionNode))) if (['target', 'test', 'when'].includes(name)) record.expressions.push({ name, fact: value, nodeId: expressionNode.id, namespaceContext: expressionNode.namespaceContext })
      }
      graph.constraints.push(record)
      if (!constraint) set.constraintIds.push(record.id)
      owner?.constraintIds.push(record.id)
      nextConstraint = record
    }
    for (const child of elements(index, node)) visit(child, module, nextOwner, nextGroup, nextConstraint)
  }
  for (const module of graph.modules) visit(index.get(module.nodeId), module)

  /** Module declarations are unique by kind and name; inline declarations are single-use instances. */
  const ownDefinitions = new Map()
  for (const definition of graph.definitions.filter(/** Tests the current entry against record.ownerDefinitionId === null. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.ownerDefinitionId === null)) {
    if (!ownDefinitions.has(definition.moduleId)) ownDefinitions.set(definition.moduleId, new Map())
    const key = `${definition.kind}:${definition.name}`
    if (ownDefinitions.get(definition.moduleId).has(key)) throw new Error(`Duplicate module definition: ${key}`)
    ownDefinitions.get(definition.moduleId).set(key, definition)
  }
  const exportedDefinitions = new Map()
  const visibleDefinitions = new Map()
  /** @param {string} moduleId Exact module context. @returns {Map<string,object>} Ordered exported definitions, with later imports and own global declarations taking precedence. */
  function exported(moduleId) {
    if (exportedDefinitions.has(moduleId)) return exportedDefinitions.get(moduleId)
    const table = new Map()
    for (const edge of graph.imports.filter(/** Tests the current entry against record.sourceModuleId === moduleId. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.sourceModuleId === moduleId))
      for (const [key, definition] of exported(edge.targetModuleId)) table.set(key, definition)
    for (const [key, definition] of ownDefinitions.get(moduleId) ?? []) if (definition.scope === 'global') table.set(key, definition)
    exportedDefinitions.set(moduleId, table)
    const visible = new Map(table)
    for (const [key, definition] of ownDefinitions.get(moduleId) ?? []) visible.set(key, definition)
    visibleDefinitions.set(moduleId, visible)
    const module = modulesById.get(moduleId)
    module.definitionBindings = Object.fromEntries([...visible].map(/** Projects the current entry as [key, definition.id]. @param input0 Input for this callback. @returns Callback result for the stated operation. */ ([key, definition]) => [key, definition.id]))
    module.exportedDefinitionIds = [...table.values()].map(/** Projects the current entry as definition.id. @param definition Input for this callback. @returns Callback result for the stated operation. */ (definition) => definition.id)
    return table
  }
  for (const module of graph.modules) exported(module.id)

  /** @param {string} moduleId Reference context. @param {string} name Exact definition name. @param {string} kind Member category. @returns {object} Definition selected by the module's ordered import and scope rules. */
  function resolveDefinition(moduleId, name, kind) {
    const definition = visibleDefinitions.get(moduleId).get(`${kind}:${name}`)
    if (!definition) throw new Error(`Unresolved ${kind} reference: ${name} in ${moduleId}`)
    return definition
  }
  /** Resolve structural definition references; inherited facts keep their determining declaration spans. */
  for (const occurrence of graph.occurrences) {
    const definition = occurrence.ref ? resolveDefinition(occurrence.moduleId, occurrence.ref, occurrence.kind) : definitionsById.get(occurrence.definitionId)
    occurrence.definitionId = definition.id
    const inherit = /** Computes inherit while retaining the determining source information. @param fact Input for this callback. @returns Callback result for the stated operation. */ (fact) => fact ? { ...fact, origin: 'definition', inheritedOrigin: fact.origin } : null
    occurrence.datatype = occurrence.attributes['as-type']?.origin === 'declared' ? occurrence.attributes['as-type'] : inherit(definition.datatype)
    occurrence.defaultValue = occurrence.attributes.default ?? inherit(definition.defaultValue)
    if (occurrence.ref) graph.references.push({ kind: 'definition', nodeId: occurrence.nodeId, attribute: 'ref', value: occurrence.ref, targetIds: [definition.id] })
  }
  /** Preserve index links as name candidates; resolving dynamic expression context belongs to downstream validators. */
  for (const constraint of graph.constraints.filter(/** Tests the current entry against record.kind === 'index-has-key'. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.kind === 'index-has-key')) {
    const name = constraint.attributes.name?.value
    const module = modulesById.get(constraint.moduleId)
    const candidates = graph.constraints.filter(/** Tests the current entry against record.kind === 'index' && record.attributes.name?.value === name && module.moduleIds.includes(record.moduleId). @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.kind === 'index' && record.attributes.name?.value === name && module.moduleIds.includes(record.moduleId))
    if (!candidates.length) throw new Error(`Unresolved constraint index name: ${name}`)
    graph.references.push({ kind: 'index', nodeId: constraint.nodeId, attribute: 'name', value: name, targetIds: candidates.map(/** Projects the current entry as record.id. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.id) })
  }
  /** Resolve explicit serialization flag references within their containing definition. */
  for (const record of [...graph.definitions, ...graph.occurrences]) for (const mapping of record.mappings) {
    const name = mapping.attributes['flag-ref']?.value
    if (name === undefined) continue
    const definition = record.id.startsWith('definition:') ? record : definitionsById.get(record.definitionId)
    const candidates = definition.flagIds.map(/** Projects the current entry as recordsById.get(id). @param id Input for this callback. @returns Callback result for the stated operation. */ (id) => recordsById.get(id)).filter(/** Tests the current entry against (flag.name ?? definitionsById.get(flag.definitionId)?.name) === name. @param flag Input for this callback. @returns Callback result for the stated operation. */ (flag) => (flag.name ?? definitionsById.get(flag.definitionId)?.name) === name)
    if (candidates.length !== 1) throw new Error(`Unresolved serialization flag reference: ${name} in ${record.id}`)
    graph.references.push({ kind: 'flag', nodeId: mapping.nodeId, attribute: 'flag-ref', value: name, targetIds: [candidates[0].id] })
  }

  /** Retain datatype declarations, complete XML restriction trees, and unchanged JSON datatype schemas. */
  const datatypeNameTypes = new Map()
  /** @param {object} type Governing datatype-name simple type. @returns {void} Follows source-declared unions and restrictions across historical type names. */
  function collectDatatypeNames(type) {
    if (datatypeNameTypes.has(type.id)) return
    datatypeNameTypes.set(type.id, type)
    for (const node of descendants(index, type)) {
      if (node.namespaceURI !== XS) continue
      for (const name of [attr(node, 'base'), ...(attr(node, 'memberTypes') ?? '').split(/\s+/u)].filter(Boolean)) {
        const base = grammar.globals.get(`simpleType:${grammar.resolveName(name, node)}`)
        if (base) collectDatatypeNames(base)
      }
    }
  }
  for (const schema of grammar.activeSchemas) for (const rule of descendants(index, schema)) {
    if (rule.namespaceURI === XS && rule.localName === 'attribute' && attr(rule, 'name') === 'as-type' && attr(rule, 'type')) {
      const type = grammar.globals.get(`simpleType:${grammar.resolveName(attr(rule, 'type'), rule)}`)
      if (!type) throw new Error(`Unresolved datatype-name grammar: ${rule.id}`)
      collectDatatypeNames(type)
    }
  }
  for (const type of datatypeNameTypes.values())
    for (const declaration of descendants(index, type).filter(/** Tests the current entry against node.namespaceURI === XS && node.localName === 'enumeration'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.namespaceURI === XS && node.localName === 'enumeration'))
      graph.datatypes.declarations.push({ name: attr(declaration, 'value'), nodeId: declaration.id, category: attr(type, 'name') })
  for (const source of xml.sources.filter(/** Tests the current entry against item.kind === 'datatype-json'. @param item Input for this callback. @returns Callback result for the stated operation. */ (item) => item.kind === 'datatype-json')) {
    const schema = JSON.parse(source.text)
    for (const [name, value] of Object.entries(schema.definitions ?? schema.$defs ?? schema)) graph.datatypes.jsonTypes.push({ name, sourceId: source.id,
      pointer: `${schema.definitions ? '/definitions' : schema.$defs ? '/$defs' : ''}/${name.replaceAll('~', '~0').replaceAll('/', '~1')}`, schema: value })
  }
  graph.grammar.entries = [...grammar.entries.values()]
  enrichDatatypeMappings(graph, grammar)

  /** Give every retained XML occurrence and attribute an explicit coverage classification. */
  const moduleNodeIds = new Set()
  const documentationNodes = new Set()
  for (const module of graph.modules) {
    const root = index.get(module.nodeId)
    for (const node of [root, ...descendants(index, root)]) {
      moduleNodeIds.add(node.id)
      if (DOCUMENTATION.has(node.localName) || ['message', 'enum'].includes(node.localName)) for (const child of [node, ...descendants(index, node)]) documentationNodes.add(child.id)
    }
  }
  for (const node of xml.nodes) {
    const source = sources.get(node.source.sourceId)
    const semanticIds = semanticByNode.get(node.id) ?? []
    const classification = source.kind === 'example' ? 'upstream-example' : source.repository !== 'https://github.com/usnistgov/OSCAL' ? 'language-resource' :
      node.kind !== 'element' ? 'lexical' : documentationNodes.has(node.id) ? 'documentation' : node.namespaceURI !== META ? 'extension' : semanticIds.length ? 'semantic' : 'semantic-detail'
    if (node.kind === 'element' && moduleNodeIds.has(node.id) && !documentationNodes.has(node.id) && node.namespaceURI === META && !KNOWN.has(node.localName)) throw new Error(`Unclassified core construct: ${node.localName}`)
    graph.coverage.nodes.push({ nodeId: node.id, classification, semanticIds })
    if (node.kind !== 'element') continue
    for (const [inventory, item] of [[graph.coverage.elements, node], ...node.attributes.map(/** Projects the current entry as [graph.coverage.attributes, attribute]. @param attribute Input for this callback. @returns Callback result for the stated operation. */ (attribute) => [graph.coverage.attributes, attribute])]) {
      const name = expandedName(item)
      if (!Object.hasOwn(inventory, name)) inventory[name] = { name: item.localName, namespaceURI: item.namespaceURI, nodeIds: [], semanticIds: [] }
      inventory[name].nodeIds.push(node.id)
      inventory[name].semanticIds.push(...semanticIds)
    }
  }
  graph.coverage.counts = Object.fromEntries(['sources', 'nodes', 'documents', 'modules', 'definitions', 'occurrences', 'modelGroups', 'constraints', 'constraintSets', 'imports', 'references'].map(/** Projects the current entry as [name, graph[name].length]. @param name Input for this callback. @returns Callback result for the stated operation. */ (name) => [name, graph[name].length]))
  return graph
}

/**
 * Links one published JSON Schema to its exact Metaschema entry module and declared roots.
 * @param {object} graph Complete release graph.
 * @param {object} schema Verified NIST JSON Schema identity and original text.
 * @param {object} generator Exact base generator and implementation identities.
 * @returns {object} Model metadata view sharing the complete release graph.
 */
export function createModelMetadata(graph, schema, generator) {
  const path = `src/metaschema/oscal_${schema.model}_metaschema.xml`
  const module = graph.modules.find(/** Tests the current entry against graph.sources.find((source) => source.id === record.sourceId).upstreamPath === path. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => graph.sources.find(/** Tests the current entry against source.id === record.sourceId. @param source Input for this callback. @returns Callback result for the stated operation. */ (source) => source.id === record.sourceId).upstreamPath === path)
  if (!module || schema.tag !== graph.tag) throw new Error(`No exact Metaschema entry module for ${schema.tag}/${schema.model}`)
  const rootDefinitionIds = module.moduleIds.flatMap(/** Projects the current entry as graph.modules.find((record) => record.id === id).rootDefinitionIds. @param id Input for this callback. @returns Callback result for the stated operation. */ (id) => graph.modules.find(/** Tests the current entry against record.id === id. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => record.id === id).rootDefinitionIds)
  if (!rootDefinitionIds.length) throw new Error(`No declared roots for ${schema.tag}/${schema.model}`)
  return { tag: graph.tag, model: schema.model, rootModuleId: module.id, moduleIds: module.moduleIds, rootDefinitionIds,
    schema: { url: schema.url, sha256: schema.sha256, sourceCommit: schema.sourceCommit, schemaId: schema.schemaId }, generator, graph }
}
