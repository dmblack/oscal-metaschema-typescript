/** @file Resolves source-backed attribute rules from each release's pinned XML Schema grammar. */
import { posix } from 'node:path'
import { attr, descendants, elements, expandedName, nodeIndex } from './tree.mjs'
/** XML Schema components use expanded names; prefix spellings carry no semantic identity. */
const XS = 'http://www.w3.org/2001/XMLSchema'
const XMLNS = 'http://www.w3.org/2000/xmlns/'

/**
 * Compiles the actual pinned grammar closure, retaining the rule supplying every effective value.
 * This is structural grammar interpretation, not XML Schema datatype or OSCAL instance validation.
 * @param {object} graph Complete retained XML resources.
 * @returns {object} Context-sensitive grammar application and public rule/datatype catalog.
 */
export function compileGrammar(graph) {
  const index = nodeIndex(graph)
  const sourceIndex = new Map(graph.sources.map(/** Projects the current entry as [source.id, source]. @param source Input for this callback. @returns Callback result for the stated operation. */ (source) => [source.id, source]))
  const schemas = graph.documents.map(/** Projects the current entry as elements(index, { children: document.roots })[0]. @param document Input for this callback. @returns Callback result for the stated operation. */ (document) => elements(index, { children: document.roots })[0])
    .filter(/** Tests the current entry against node?.namespaceURI === XS && node.localName === 'schema'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node?.namespaceURI === XS && node.localName === 'schema')
  const main = schemas.filter(/** Tests the current entry against /(?:^|\/)metaschema\.xsd$/u.test(sourceIndex.get(node.source.sourceId).upstreamPath). @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => /(?:^|\/)metaschema\.xsd$/u.test(sourceIndex.get(node.source.sourceId).upstreamPath))
  if (main.length !== 1) throw new Error('One pinned Metaschema entry grammar is required')
  const active = new Map()
  const contexts = new Map()
  const globals = new Map()

  /** @param {object} schema Pinned schema root. @param {string} inherited Namespace for a chameleon include. @returns {void} Indexes only the grammar's explicit include/import closure. */
  function include(schema, inherited = '') {
    const source = sourceIndex.get(schema.source.sourceId)
    const targetNamespace = attr(schema, 'targetNamespace') ?? inherited
    const identity = `${schema.id}:${targetNamespace}`
    if (active.has(identity)) return
    if (contexts.has(schema.id) && contexts.get(schema.id).targetNamespace !== targetNamespace)
      throw new Error('A chameleon schema used in multiple namespaces requires separate grammar contexts')
    active.set(identity, schema)
    const context = { targetNamespace, chameleon: attr(schema, 'targetNamespace') === undefined,
      elementForm: attr(schema, 'elementFormDefault') ?? 'unqualified', attributeForm: attr(schema, 'attributeFormDefault') ?? 'unqualified' }
    for (const node of [schema, ...descendants(index, schema)]) contexts.set(node.id, context)
    for (const node of elements(index, schema)) {
      if (node.namespaceURI !== XS) continue
      if (node.localName === 'include' || node.localName === 'import') {
        const location = attr(node, 'schemaLocation')
        if (!location) throw new Error(`Unlocated grammar dependency: ${node.id}`)
        const path = posix.normalize(posix.join(posix.dirname(source.upstreamPath), location))
        const dependency = schemas.find(/** Tests the current entry against { const input = sourceIndex.get(candidate.source.sourceId) return input.repository === source.repository && input.commit === source.commit && input.upstreamPath === path }. @param candidate Input for this callback. @returns Callback result for the stated operation. */ (candidate) => {
          const input = sourceIndex.get(candidate.source.sourceId)
          return input.repository === source.repository && input.commit === source.commit && input.upstreamPath === path
        })
        if (!dependency) throw new Error(`Grammar dependency is not locked: ${path}`)
        include(dependency, node.localName === 'include' ? targetNamespace : '')
      } else if (attr(node, 'name') !== undefined) {
        const key = `${node.localName}:{${targetNamespace}}${attr(node, 'name')}`
        if (globals.has(key)) throw new Error(`Duplicate grammar component: ${key}`)
        globals.set(key, node)
      }
    }
  }
  include(main[0])

  /** @param {string} name QName value. @param {object} node Declaring grammar node. @returns {string} Expanded QName. */
  function resolveName(name, node) {
    const split = name.indexOf(':')
    const prefix = split < 0 ? '' : name.slice(0, split)
    const local = split < 0 ? name : name.slice(split + 1)
    const namespace = node.namespaceContext[prefix] ?? (prefix === '' && contexts.get(node.id)?.chameleon ? contexts.get(node.id).targetNamespace : '')
    if (prefix && !namespace) throw new Error(`Undeclared grammar QName prefix: ${name}`)
    return `{${namespace}}${local}`
  }
  /** @param {string} kind Component category. @param {string} name QName. @param {object} node Declaring node. @returns {object|null} Exact component, or null for a built-in XML Schema type. */
  function component(kind, name, node) {
    const expanded = resolveName(name, node)
    if ((kind === 'complexType' || kind === 'simpleType') && expanded.startsWith(`{${XS}}`)) return null
    const found = globals.get(`${kind}:${expanded}`)
    if (!found) throw new Error(`Unresolved grammar ${kind}: ${name} at ${node.id}`)
    return found
  }
  /** @param {object} node Element or attribute rule. @param {string} kind Component kind. @returns {object} Referenced declaration or the local rule. */
  function dereference(node, kind) { return attr(node, 'ref') === undefined ? node : component(kind, attr(node, 'ref'), node) }
  /** @param {object} rule Element declaration. @returns {object|null} Inline or named governing type. */
  function typeOf(rule) {
    const own = elements(index, rule).find(/** Tests the current entry against child.namespaceURI === XS && ['complexType', 'simpleType'].includes(child.localName). @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.namespaceURI === XS && ['complexType', 'simpleType'].includes(child.localName))
    if (own) return own
    if (!attr(rule, 'type')) return null
    const key = resolveName(attr(rule, 'type'), rule)
    if (key.startsWith(`{${XS}}`)) return null
    const type = globals.get(`complexType:${key}`) ?? globals.get(`simpleType:${key}`)
    if (!type) throw new Error(`Unresolved grammar type: ${attr(rule, 'type')}`)
    return type
  }
  const shapes = new Map()
  const visiting = new Set()
  /** @param {object|null} type Governing type. @returns {object} Effective content particle containers and attribute rules. */
  function shape(type) {
    if (!type || type.localName === 'simpleType') return { particles: [], attributes: new Map() }
    if (shapes.has(type.id)) return shapes.get(type.id)
    if (visiting.has(type.id)) throw new Error(`Cyclic grammar type derivation: ${type.id}`)
    visiting.add(type.id)
    const children = elements(index, type).filter(/** Tests the current entry against child.namespaceURI === XS && child.localName !== 'annotation'. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.namespaceURI === XS && child.localName !== 'annotation')
    const content = children.find(/** Tests the current entry against ['complexContent', 'simpleContent'].includes(child.localName). @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => ['complexContent', 'simpleContent'].includes(child.localName))
    const derivation = content && elements(index, content).find(/** Tests the current entry against ['extension', 'restriction'].includes(child.localName). @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => ['extension', 'restriction'].includes(child.localName))
    const container = derivation ?? type
    const baseName = derivation && attr(derivation, 'base')
    const baseKey = baseName && resolveName(baseName, derivation)
    const baseType = baseKey && !baseKey.startsWith(`{${XS}}`) ? globals.get(`complexType:${baseKey}`) ?? globals.get(`simpleType:${baseKey}`) : null
    if (baseKey && !baseKey.startsWith(`{${XS}}`) && !baseType) throw new Error(`Missing grammar base: ${baseName}`)
    const base = shape(baseType)
    const particles = elements(index, container).filter(/** Tests the current entry against child.namespaceURI === XS && ['sequence', 'choice', 'all', 'group', 'element', 'any'].includes(child.localName). @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.namespaceURI === XS && ['sequence', 'choice', 'all', 'group', 'element', 'any'].includes(child.localName))
    const attributes = new Map(base.attributes)
    /** @param {object} parent Attribute container. @param {Set<string>} seen Attribute-group ancestry. @returns {void} Resolves declared attribute uses and group references in context. */
    function attributesFrom(parent, seen = new Set()) {
      for (const use of elements(index, parent)) {
        if (use.namespaceURI !== XS) continue
        if (use.localName === 'attributeGroup') {
          const group = dereference(use, 'attributeGroup')
          if (seen.has(group.id)) throw new Error('Recursive grammar attribute group')
          attributesFrom(group, new Set([...seen, group.id]))
        } else if (use.localName === 'attribute') {
          const declaration = dereference(use, 'attribute')
          const context = contexts.get(declaration.id)
          const global = globals.get(`attribute:{${context.targetNamespace}}${attr(declaration, 'name')}`)?.id === declaration.id
          const namespace = global || (attr(declaration, 'form') ?? context.attributeForm) === 'qualified' ? context.targetNamespace : ''
          const key = namespace ? `{${namespace}}${attr(declaration, 'name')}` : attr(declaration, 'name')
          if (attr(use, 'use') === 'prohibited') attributes.delete(key)
          else attributes.set(key, { use, declaration })
        }
      }
    }
    attributesFrom(container)
    const output = { particles: derivation?.localName === 'extension' && content.localName === 'complexContent' ? [...base.particles, ...particles] : particles, attributes }
    visiting.delete(type.id)
    shapes.set(type.id, output)
    return output
  }
  const entries = new Map()
  const applications = new Map()
  /** @param {object} rule Matched element declaration. @returns {object} Source-backed grammar catalog entry. */
  function entryFor(rule) {
    if (entries.has(rule.id)) return entries.get(rule.id)
    const type = typeOf(rule)
    const effective = shape(type)
    const defaults = Object.create(null)
    for (const [name, { use, declaration }] of effective.attributes) {
      const supplier = attr(use, 'default') !== undefined || attr(use, 'fixed') !== undefined ? use : declaration
      const constraint = supplier.attributes.find(/** Tests the current entry against item.namespaceURI === null && ['fixed', 'default'].includes(item.localName). @param item Input for this callback. @returns Callback result for the stated operation. */ (item) => item.namespaceURI === null && ['fixed', 'default'].includes(item.localName))
      if (constraint) defaults[name] = { value: constraint.value, origin: constraint.localName === 'fixed' ? 'grammar-fixed' : 'grammar-default', source: constraint.source, nodeId: supplier.id }
    }
    const entry = { ruleNodeId: rule.id, elementName: attr(rule, 'name'), typeName: attr(type ?? {}, 'name') ?? attr(rule, 'type') ?? null,
      defaults, attributeRules: [...effective.attributes.values()].map(/** Projects the current entry as use.id. @param input0 Input for this callback. @returns Callback result for the stated operation. */ ({ use }) => use.id) }
    entries.set(rule.id, entry)
    return entry
  }

  /**
   * Builds a small epsilon-NFA for a type's immediate child content. Declaration-labelled transitions
   * retain sequence position and branch identity instead of choosing rules by element name alone.
   * @param {object[]} particles Effective content particles.
   * @returns {object} NFA with a finite state inventory.
   */
  function automaton(particles) {
    const states = []
    /** @returns {number} Fresh state index. */
    function state() { states.push({ epsilon: [], transitions: [] }); return states.length - 1 }
    /** @param {object} particle Content particle. @param {Set<string>} ancestry Referenced group ancestry. @returns {[number,number]} Entry and exit states. */
    function build(particle, ancestry = new Set()) {
      const start = state(), end = state()
      const min = Number(attr(particle, 'minOccurs') ?? '1')
      const max = attr(particle, 'maxOccurs') ?? '1'
      if (!Number.isSafeInteger(min) || min > 100 || (max !== 'unbounded' && (!/^\d+$/u.test(max) || Number(max) > 100))) throw new Error('Unsupported grammar occurrence bound')
      /** @returns {[number,number]} One copy of the particle body. */
      function body() {
        const a = state(), b = state()
        if (particle.localName === 'element' || particle.localName === 'any') {
          const declaration = particle.localName === 'element' ? dereference(particle, 'element') : null
          states[a].transitions.push({ to: b, declaration, wildcard: declaration ? null : particle })
        } else {
          const group = particle.localName === 'group' ? dereference(particle, 'group') : particle
          if (ancestry.has(group.id)) throw new Error('Recursive grammar model group')
          const children = elements(index, group).filter(/** Tests the current entry against child.namespaceURI === XS && child.localName !== 'annotation'. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => child.namespaceURI === XS && child.localName !== 'annotation')
          if (particle.localName === 'all') throw new Error('Unsupported xs:all grammar particle')
          if (particle.localName === 'choice') {
            for (const child of children) { const [c, d] = build(child, ancestry); states[a].epsilon.push(c); states[d].epsilon.push(b) }
            if (!children.length) states[a].epsilon.push(b)
          } else {
            let previous = a
            for (const child of children) { const [c, d] = build(child, new Set([...ancestry, group.id])); states[previous].epsilon.push(c); previous = d }
            states[previous].epsilon.push(b)
          }
        }
        return [a, b]
      }
      let previous = start
      for (let count = 0; count < min; count += 1) { const [a, b] = body(); states[previous].epsilon.push(a); previous = b }
      states[previous].epsilon.push(end)
      if (max === 'unbounded') { const [a, b] = body(); states[previous].epsilon.push(a); states[b].epsilon.push(previous) }
      else for (let count = min; count < Number(max); count += 1) { const [a, b] = body(); states[previous].epsilon.push(a); states[b].epsilon.push(end); previous = b }
      return [start, end]
    }
    const start = state(), end = state()
    let previous = start
    for (const particle of particles) { const [a, b] = build(particle); states[previous].epsilon.push(a); previous = b }
    states[previous].epsilon.push(end)
    return { states, start, end }
  }
  const machines = new Map()
  /** @param {object} rule Parent declaration. @param {object[]} children Source-ordered instance elements. @returns {(object|null)[]} Unambiguous governing declarations, with null for accepted wildcards. */
  function match(rule, children) {
    if (!machines.has(rule.id)) machines.set(rule.id, automaton(shape(typeOf(rule)).particles))
    const machine = machines.get(rule.id)
    /** @param {Map<number,Map<string,object[]>>} values Current state paths. @returns {Map<number,Map<string,object[]>>} Epsilon closure retaining at most two distinct assignments per state. */
    function closure(values) {
      const queue = [...values.keys()]
      while (queue.length) {
        const id = queue.shift()
        for (const next of machine.states[id].epsilon) {
          if (!values.has(next)) values.set(next, new Map())
          for (const [key, path] of values.get(id)) if (!values.get(next).has(key) && values.get(next).size < 2) { values.get(next).set(key, path); queue.push(next) }
        }
      }
      return values
    }
    let current = closure(new Map([[machine.start, new Map([['', []]])]]))
    for (const child of children) {
      const next = new Map()
      for (const [id, paths] of current) for (const transition of machine.states[id].transitions) {
        const declaration = transition.declaration
        const context = declaration && contexts.get(declaration.id)
        const global = declaration && globals.get(`element:{${context.targetNamespace}}${attr(declaration, 'name')}`)?.id === declaration.id
        const namespace = declaration && (global || (attr(declaration, 'form') ?? context.elementForm) === 'qualified' ? context.targetNamespace : '')
        const permitted = declaration ? child.localName === attr(declaration, 'name') && (child.namespaceURI ?? '') === namespace : true
        if (!permitted) continue
        if (!next.has(transition.to)) next.set(transition.to, new Map())
        for (const [key, path] of paths) {
          const updated = `${key}/${declaration?.id ?? '*'}`
          if (next.get(transition.to).size < 2) next.get(transition.to).set(updated, [...path, declaration])
        }
      }
      current = closure(next)
    }
    const results = current.get(machine.end)
    if (!results?.size) throw new Error(`Pinned grammar content does not match ${attr(rule, 'name')}: ${children.map(/** Projects the current entry as node.localName. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.localName).join(', ')}`)
    if (results.size > 1) throw new Error(`Ambiguous pinned grammar declaration assignment: ${attr(rule, 'name')}`)
    return [...results.values()][0]
  }
  /** @param {object} node Instance element. @param {object} rule Context-selected element declaration. @param {Set<string>} opaque Documentation and example subtrees without derived defaults. @returns {void} Applies exact rule defaults recursively outside opaque content. */
  function apply(node, rule, opaque = new Set(['description', 'remarks', 'example', 'schema-name', 'formal-name', 'message'])) {
    const entry = entryFor(rule)
    const facts = Object.assign(Object.create(null), entry.defaults)
    for (const attribute of node.attributes) {
      if (attribute.namespaceURI === XMLNS) continue
      facts[expandedName(attribute)] = { value: attribute.value, origin: 'declared', source: attribute.source, nodeId: node.id }
    }
    applications.set(node.id, { ruleNodeId: rule.id, attributes: facts })
    if (opaque.has(node.localName)) return
    const children = elements(index, node)
    const assignments = match(rule, children)
    for (let position = 0; position < children.length; position += 1) if (assignments[position]) apply(children[position], assignments[position], opaque)
  }
  const root = globals.get(`element:{${attr(main[0], 'targetNamespace')}}METASCHEMA`)
  if (!root) throw new Error('Pinned grammar has no METASCHEMA root')
  return { apply: /** Implements the apply callback for this operation. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => apply(node, root), applications, entries, activeSchemas: [...active.values()], contexts, globals, resolveName }
}
