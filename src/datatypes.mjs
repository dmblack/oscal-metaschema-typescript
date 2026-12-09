/** @file Retains source-backed compiler datatype mappings across historical and current Metaschema dialects. */
import { attr, descendants, elements, nodeIndex, textContent } from './tree.mjs'
/** Datatype resources include literal XPath-JSON structures as well as later out-of-line JSON definitions. */
const XSL = 'http://www.w3.org/1999/XSL/Transform'
const XS = 'http://www.w3.org/2001/XMLSchema'

/**
 * Enriches the datatype catalog from explicit upstream tables, literal JSON mappings and compiler rules.
 * No XSLT is executed. Rules that compute values remain source-linked rules for downstream tools.
 * @param {object} graph Complete retained release graph with datatype name declarations.
 * @param {object} grammar Pinned grammar contexts, including effective chameleon namespaces.
 * @returns {void} Adds explicit bindings, JSON literal schemas and governing compiler-rule references.
 */
export function enrichDatatypeMappings(graph, grammar) {
  const index = nodeIndex(graph)
  const declarations = new Set(graph.datatypes.declarations.map(/** Projects the current entry as item.name. @param item Input for this callback. @returns Callback result for the stated operation. */ (item) => item.name))
  const sourceById = new Map(graph.sources.map(/** Projects the current entry as [source.id, source]. @param source Input for this callback. @returns Callback result for the stated operation. */ (source) => [source.id, source]))
  const tables = []
  const literals = []
  const rules = []
  /** @param {object} entry Literal or computed compiler mapping root. @param {string} name Lexical datatype key. @returns {object} Complete literal value, or an explicit unevaluated computed rule. */
  function mapping(entry, name) {
    const computed = descendants(index, entry).filter(/** Tests the current entry against node.namespaceURI === XSL. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.namespaceURI === XSL)
    return { id: `mapping:${entry.id}`, name, nodeId: entry.id, form: computed.length ? 'computed' : 'literal',
      schema: computed.length ? null : literal(entry), expressionNodeIds: computed.map(/** Projects the current entry as node.id. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.id) }
  }
  /** @param {object} node Literal XPath-JSON node. @returns {object|string|number|boolean|null} Complete decoded JSON value; computed constructors are explicitly unsupported here. */
  function literal(node) {
    if (node.localName === 'map') return Object.fromEntries(elements(index, node).map(/** Projects each input entry into the source-linked output representation. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => {
      const key = attr(child, 'key')
      if (key === undefined) throw new Error(`Unkeyed literal datatype schema: ${child.id}`)
      return [key, literal(child)]
    }))
    if (node.localName === 'array') return elements(index, node).map(literal)
    const text = textContent(index, node)
    if (text.includes('{') && node.namespaceURI === XSL) throw new Error(`Computed datatype literal cannot be evaluated: ${node.id}`)
    if (node.localName === 'string') return text
    if (node.localName === 'number' && Number.isFinite(Number(text))) return Number(text)
    if (node.localName === 'boolean' && ['true', 'false'].includes(text)) return text === 'true'
    if (node.localName === 'null') return null
    throw new Error(`Unsupported datatype JSON literal: ${node.name}`)
  }
  /** Compiler tables and rules are linked independently, preserving computed historical behavior as source. */
  for (const node of graph.nodes) {
    if (node.kind !== 'element' || node.namespaceURI !== XSL) continue
    const path = sourceById.get(node.source.sourceId).upstreamPath
    if (!/make-(?:metaschema-xsd|json-schema-metamap)\.xsl$|datatypes\.xsl$/u.test(path)) continue
    const name = attr(node, 'name')
    if ((node.localName === 'variable' && ['type-map', 'datatype-map', 'datatypes', 'deprecation-map'].includes(name)) ||
      (node.localName === 'template' && (name === 'assign-datatype' || attr(node, 'mode') === 'object-type'))) {
      rules.push({ nodeId: node.id, kind: node.localName, attributes: Object.fromEntries(node.attributes.map(/** Projects the current entry as [item.name, item.value]. @param item Input for this callback. @returns Callback result for the stated operation. */ (item) => [item.name, item.value])), namespaceContext: node.namespaceContext })
    }
    if (node.localName === 'variable' && name === 'type-map') {
      for (const entry of elements(index, node)) if (attr(entry, 'as-type') !== undefined)
        tables.push({ name: attr(entry, 'as-type'), targetName: textContent(index, entry).trim(), preferredName: attr(entry, 'prefer') ?? null, nodeId: entry.id })
    }
    if (node.localName === 'variable' && name === 'datatypes') {
      for (const entry of elements(index, node)) if (entry.namespaceURI !== XSL && entry.localName === 'map')
        literals.push(mapping(entry, attr(entry, 'key')))
    }
    if (node.localName === 'template' && attr(node, 'mode') === 'object-type') {
      const match = /^\*\[@as-type=(['"])([^'"]+)\1\]$/u.exec(attr(node, 'match') ?? '')
      const children = elements(index, node)
      if (match && children.length && children.every(/** Tests the current entry against child.namespaceURI !== XSL. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.namespaceURI !== XSL)) {
        const wrapper = { ...node, localName: 'map' }
        literals.push(mapping(wrapper, match[2]))
      }
    }
  }
  /** Preserve complete named XSD type catalogs, including markup bases and historical builtin inventories. */
  for (const document of graph.documents) {
    const schema = elements(index, { children: document.roots })[0]
    if (schema?.namespaceURI !== XS || schema.localName !== 'schema') continue
    const builtinIds = new Set(descendants(index, schema).filter(/** Tests the current entry against node.namespaceURI === XS && node.localName === 'annotation' && attr(node, 'id') === 'built-in-types'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.namespaceURI === XS && node.localName === 'annotation' && attr(node, 'id') === 'built-in-types')
      .flatMap(/** Projects the current entry as descendants(index, node).map((child) => child.id). @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => descendants(index, node).map(/** Projects the current entry as child.id. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.id)))
    for (const node of descendants(index, schema)) {
      if (node.namespaceURI !== XS || !['simpleType', 'complexType'].includes(node.localName) || attr(node, 'name') === undefined) continue
      const children = descendants(index, node)
      const derivation = children.find(/** Tests the current entry against child.namespaceURI === XS && ['restriction', 'extension'].includes(child.localName). @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.namespaceURI === XS && ['restriction', 'extension'].includes(child.localName))
      const builtin = builtinIds.has(node.id)
      graph.datatypes.xmlTypes.push({ name: attr(node, 'name'), nodeId: node.id,
        declarationKind: builtin ? 'builtin-inventory' : 'type',
        namespace: builtin ? XS : grammar.contexts.get(node.id)?.targetNamespace ?? attr(schema, 'targetNamespace') ?? null,
        base: derivation ? attr(derivation, 'base') ?? null : null,
        facets: children.filter(/** Tests the current entry against child.namespaceURI === XS && ['pattern', 'enumeration', 'whiteSpace', 'length', 'minLength', 'maxLength', 'minInclusive', 'maxInclusive', 'minExclusive', 'maxExclusive', 'totalDigi. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.namespaceURI === XS && ['pattern', 'enumeration', 'whiteSpace', 'length', 'minLength', 'maxLength', 'minInclusive', 'maxInclusive', 'minExclusive', 'maxExclusive', 'totalDigits', 'fractionDigits'].includes(child.localName)).map(/** Projects the current entry as child.id. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.id) })
    }
  }
  for (const type of graph.datatypes.jsonTypes) type.id = `json:${type.sourceId}:${type.pointer}`
  graph.datatypes.jsonMappings = literals
  graph.datatypes.mappingRules = rules
  graph.datatypes.bindings = [...declarations].map(/** Projects each input entry into the source-linked output representation. @param name Input for this callback. @returns Callback result for the stated operation. */ (name) => {
    const table = tables.filter(/** Tests the current entry against entry.name === name. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.name === name)
    if (table.length > 1) throw new Error(`Ambiguous datatype mapping table: ${name}`)
    const target = table[0]?.targetName ?? name
    return { name, targetName: target, preferredName: table[0]?.preferredName ?? null, mappingNodeId: table[0]?.nodeId ?? null,
      xmlTypeNodeIds: graph.datatypes.xmlTypes.filter(/** Tests the current entry against entry.name === target. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.name === target).map(/** Projects the current entry as entry.nodeId. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.nodeId),
      jsonTypeIds: graph.datatypes.jsonTypes.filter(/** Tests the current entry against entry.name === target. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.name === target).map(/** Projects the current entry as entry.id. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.id),
      jsonMappingIds: literals.filter(/** Tests the current entry against entry.name === name. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.name === name).map(/** Projects the current entry as entry.id. @param entry Input for this callback. @returns Callback result for the stated operation. */ (entry) => entry.id) }
  })
}
