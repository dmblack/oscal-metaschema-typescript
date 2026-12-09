/** @file Preserves ordered XML syntax and namespace-aware entity occurrences with exact original-source spans. */
import { SaxesParser } from 'saxes'
import { posix } from 'node:path'
import { createHash } from 'node:crypto'

/** Reserved XML namespaces never depend on a source prefix spelling. */
const XML = 'http://www.w3.org/XML/1998/namespace'
const XMLNS = 'http://www.w3.org/2000/xmlns/'
const PREDEFINED = { amp: '&', lt: '<', gt: '>', apos: "'", quot: '"' }

/**
 * Reports XML or locked-resource failures with source identity and original character offset.
 * @param {object} source Immutable source resource.
 * @param {number} offset Original UTF-16 offset.
 * @param {string} message Specific unsupported or malformed construct.
 * @returns {never} Throws a deterministic diagnostic.
 */
function fail(source, offset, message) {
  throw new Error(`${source.upstreamPath}:${offset}: ${message}`)
}

/**
 * Decodes XML character/predefined references without interpreting custom entities or changing lexical storage.
 * @param {string} value Lexical XML value.
 * @param {object} source Original source for diagnostics.
 * @param {number} offset Value's source offset.
 * @param {boolean} attribute Whether XML attribute whitespace normalization applies.
 * @param {string} version Governing XML version for newline normalization.
 * @returns {string} XML-normalized character value.
 */
function decode(value, source, offset, attribute = false, version = '1.0') {
  let normalized = value.replace(version === '1.1' ? /\r(?:\n|\u0085)?|[\u0085\u2028]/gu : /\r\n?/gu, '\n')
  if (attribute) normalized = normalized.replace(/[\t\n]/gu, ' ')
  return normalized.replace(/&([^;]+);/gu,
    /** @param {string} match Complete reference. @param {string} name Entity or character reference. @returns {string} Decoded character sequence. */
    (match, name) => {
      if (Object.hasOwn(PREDEFINED, name)) return PREDEFINED[name]
      if (/^#x[0-9a-f]+$/iu.test(name)) return String.fromCodePoint(Number.parseInt(name.slice(2), 16))
      if (/^#\d+$/u.test(name)) return String.fromCodePoint(Number.parseInt(name.slice(1), 10))
      return fail(source, offset, `Custom entities are not supported in attributes or this lexical context: ${match}`)
    }
  )
}

/**
 * Splits a QName without treating prefix spelling as namespace identity.
 * @param {string} name Lexical qualified name.
 * @returns {{prefix:string,localName:string}} QName components.
 */
function qname(name) {
  const separator = name.indexOf(':')
  return separator < 0 ? { prefix: '', localName: name } :
    { prefix: name.slice(0, separator), localName: name.slice(separator + 1) }
}

/**
 * Finds a markup terminator while respecting quoted attribute and DTD literal values.
 * @param {string} text Original XML text.
 * @param {number} start Beginning of markup.
 * @param {boolean} dtd Whether an internal subset can contain greater-than characters.
 * @returns {number} Exclusive markup end or -1.
 */
function markupEnd(text, start, dtd = false) {
  let quote = null
  let depth = 0
  for (let index = start; index < text.length; index += 1) {
    const char = text[index]
    if (quote) { if (char === quote) quote = null; continue }
    if (char === '"' || char === "'") { quote = char; continue }
    if (dtd && char === '[') depth += 1
    if (dtd && char === ']') depth -= 1
    if (char === '>' && depth === 0) return index + 1
  }
  return -1
}

/**
 * Parses ordered XML sources using only supplied locked external entity resources.
 * The public AST retains every lexical node and entity reference. Expanded entity children have
 * occurrence-specific IDs and inclusion ancestry. Saxes independently verifies each expanded module.
 * @param {object[]} inputs Verified UTF-8 resources with repository, commit, upstreamPath, kind and text.
 * @returns {{sources:object[],nodes:object[],documents:object[]}} Complete source-linked flat XML graph.
 */
export function parseXmlSources(inputs) {
  for (const source of inputs)
    if (typeof source.text !== 'string' || !/^[0-9a-f]{64}$/u.test(source.sha256) || createHash('sha256').update(source.text, 'utf8').digest('hex') !== source.sha256)
      throw new Error(`Original source digest differs: ${source.upstreamPath}`)
  const ordered = [...inputs].sort(
    /** @param {object} left First source. @param {object} right Second source. @returns {number} Immutable source order. */
    (left, right) => {
      const a = `${left.repository}/${left.commit}/${left.upstreamPath}`, b = `${right.repository}/${right.commit}/${right.upstreamPath}`
      return a < b ? -1 : a > b ? 1 : 0
    }
  )
  const sources = ordered.map(
    /** @param {object} source Verified source resource. @param {number} index Canonical source position. @returns {object} Public immutable source identity and original text. */
    (source, index) => ({ id: `f${index}`, kind: source.kind, repository: source.repository,
      commit: source.commit, upstreamPath: source.upstreamPath, url: source.url, sha256: source.sha256, text: source.text })
  )
  const sourceByPath = new Map(sources.map(
    /** @param {object} source Source identity. @returns {[string,object]} Exact repository/commit/path lookup. */
    (source) => [`${source.repository}#${source.commit}:${source.upstreamPath}`, source]
  ))
  if (sourceByPath.size !== sources.length) throw new Error('Duplicate XML source identity')
  const nodes = []
  const documents = []
  let expandedCharacters = 0

  /**
   * Parses one document or entity occurrence with its inherited namespace and entity environment.
   * @param {object} source Exact original source.
   * @param {Map<string,string>} inheritedNamespaces Invocation namespace context.
   * @param {Map<string,object>} inheritedEntities Locked entity declarations.
   * @param {string[]} inclusion Entity occurrence ancestry.
   * @param {string[]} activeFiles Source ancestry for cycle detection.
   * @param {boolean} fragment Whether this is an external parsed entity.
   * @param {string} inheritedVersion Including document's XML version.
   * @returns {{roots:string[],expanded:string}} Occurrence roots and a validation-only expanded clone.
   */
  function parse(source, inheritedNamespaces, inheritedEntities, inclusion = [], activeFiles = [], fragment = false, inheritedVersion = '1.0') {
    if (activeFiles.includes(source.id) || activeFiles.length >= 32) fail(source, 0, 'Recursive or excessive entity expansion')
    expandedCharacters += source.text.length
    if (expandedCharacters > 100_000_000) fail(source, 0, 'Entity expansion exceeds the explicit compiler limit')
    const entities = new Map(inheritedEntities)
    const roots = []
    const stack = []
    const expanded = []
    const text = source.text
    const version = /^\uFEFF?<\?xml\s[^?]*?version\s*=\s*(["'])([^"']+)\1/u.exec(text)?.[2] ?? inheritedVersion
    if (!['1.0', '1.1'].includes(version) || (fragment && inheritedVersion === '1.0' && version === '1.1')) fail(source, 0, 'Unsupported XML version or entity version mismatch')
    let cursor = 0

    /** @param {number} start Original offset. @param {number} end Exclusive end. @returns {object} Exact original text span. */
    function span(start, end) { return { sourceId: source.id, start, end } }

    /** @param {object} node New lexical node. @returns {object} Registered occurrence linked into source order. */
    function append(node) {
      node.id = `n${nodes.length}`
      node.inclusion = [...inclusion]
      nodes.push(node)
      const children = stack.length ? stack[stack.length - 1].node.children : roots
      children.push(node.id)
      return node
    }

    /** @returns {Map<string,string>} Current namespace bindings, independent of JavaScript object prototypes. */
    function namespaces() { return stack.length ? stack[stack.length - 1].namespaces : inheritedNamespaces }

    /** An external entity's UTF-8 signature is retained lexically but is not replacement content. */
    if (fragment && text.startsWith('\uFEFF')) {
      append({ kind: 'declaration', value: '\uFEFF', source: span(0, 1) })
      cursor = 1
    }

    while (cursor < text.length) {
      const start = cursor
      if (text.startsWith('<!--', cursor) || text.startsWith('<![CDATA[', cursor) || text.startsWith('<?', cursor)) {
        const comment = text.startsWith('<!--', cursor)
        const cdata = text.startsWith('<![CDATA[', cursor)
        const opener = comment ? '<!--' : cdata ? '<![CDATA[' : '<?'
        const closer = comment ? '-->' : cdata ? ']]>' : '?>'
        const end = text.indexOf(closer, cursor + opener.length)
        if (end < 0) fail(source, cursor, 'Unterminated lexical XML node')
        cursor = end + closer.length
        const body = text.slice(start + opener.length, end)
        const declaration = !comment && !cdata && /^xml(?:\s|$)/u.test(body)
        if (fragment && declaration && (start !== (text.startsWith('\uFEFF') ? 1 : 0) || !/^xml\s+(?:version\s*=\s*(?:"1\.[01]"|'1\.[01]')\s+)?encoding\s*=\s*(?:"UTF-8"|'UTF-8')\s*$/iu.test(body)))
          fail(source, start, 'Malformed external entity text declaration')
        if (declaration && /\bencoding\s*=\s*(["'])(?!UTF-8\1)/iu.test(body))
          fail(source, start, 'Only XML encoded as UTF-8 is supported')
        const target = !comment && !cdata ? /^\S+/u.exec(body)?.[0] : undefined
        append({ kind: comment ? 'comment' : cdata ? 'cdata' : declaration ? 'declaration' : 'processing-instruction',
          value: body, ...(target ? { target } : {}), source: span(start, cursor) })
        if (!fragment || !declaration) expanded.push(text.slice(start, cursor))
        continue
      }
      if (text.startsWith('<!DOCTYPE', cursor)) {
        cursor = markupEnd(text, cursor, true)
        if (cursor < 0 || fragment || stack.length) fail(source, start, 'Unsupported or unterminated DOCTYPE placement')
        const raw = text.slice(start, cursor)
        const doctype = append({ kind: 'doctype', value: raw, source: span(start, cursor) })
        const opening = /^<!DOCTYPE\s+[^\s[>]+\s*/u.exec(raw)
        if (!opening || !/^(?:\[[\s\S]*\]\s*)?>$/u.test(raw.slice(opening[0].length)))
          fail(source, start, 'External DTD subsets are unsupported; declare locked general entities in an internal subset')
        const subsetStart = raw.indexOf('[')
        if (subsetStart >= 0) {
          const subset = raw.slice(subsetStart + 1, raw.lastIndexOf(']'))
          const pattern = /\s+|<!--[\s\S]*?-->|<!ENTITY\s+[^>]*>/gyu
          let consumed = 0
          while (consumed < subset.length) {
            pattern.lastIndex = consumed
            const token = pattern.exec(subset)
            if (!token) fail(source, start + subsetStart + 1 + consumed, 'Unsupported DTD construct or parameter entity')
            consumed = pattern.lastIndex
            if (!token[0].startsWith('<!ENTITY')) continue
            const match = /^<!ENTITY\s+([A-Za-z_:][A-Za-z0-9_.:-]*)\s+SYSTEM\s+(["'])(.*?)\2\s*>$/u.exec(token[0])
            if (!match) fail(source, start + subsetStart + 1 + token.index, 'Only locked external parsed general entities are supported')
            if (entities.has(match[1])) fail(source, start, `Duplicate entity declaration: ${match[1]}`)
            const declaration = span(start + subsetStart + 1 + token.index, start + subsetStart + 1 + token.index + token[0].length)
            const path = posix.normalize(posix.join(posix.dirname(source.upstreamPath), match[3]))
            if (/^[a-z][a-z0-9+.-]*:/iu.test(match[3]) || match[3].startsWith('/') || match[3].includes('\\') || path.startsWith('../'))
              fail(source, declaration.start, `Unsupported entity target: ${match[3]}`)
            const target = sourceByPath.get(`${source.repository}#${source.commit}:${path}`)
            if (!target || target.kind !== 'entity') fail(source, declaration.start, `Entity target is not locked: ${path}`)
            entities.set(match[1], { target, declaration, doctypeId: doctype.id })
          }
        }
        expanded.push(raw)
        continue
      }
      if (text.startsWith('</', cursor)) {
        cursor = markupEnd(text, cursor)
        if (cursor < 0 || !stack.length) fail(source, start, 'Unmatched XML closing element')
        const name = text.slice(start + 2, cursor - 1).trim()
        const opened = stack.pop()
        if (opened.node.name !== name) fail(source, start, `Closing element differs from ${opened.node.name}`)
        opened.node.closeSource = span(start, cursor)
        opened.node.source.end = cursor
        expanded.push(text.slice(start, cursor))
        continue
      }
      if (text[cursor] === '<') {
        cursor = markupEnd(text, cursor)
        if (cursor < 0 || text.startsWith('<!', start)) fail(source, start, 'Unsupported or unterminated XML markup')
        const raw = text.slice(start, cursor)
        const match = /^<([^\s<>/="'!?]+)/u.exec(raw)
        if (!match) fail(source, start, 'Missing XML element name')
        const name = match[1]
        const attributes = []
        const environment = new Map(namespaces())
        const attributePattern = /\s+([^\s<>/="'!?]+)\s*=\s*(["'])([\s\S]*?)\2/gyu
        let index = match[0].length
        while (!/^\s*\/?\s*>$/u.test(raw.slice(index))) {
          attributePattern.lastIndex = index
          const attribute = attributePattern.exec(raw)
          if (!attribute) fail(source, start + index, 'Malformed XML attribute')
          index = attributePattern.lastIndex
          const parts = qname(attribute[1])
          const value = decode(attribute[3], source, start + attribute.index, true, version)
          attributes.push({ name: attribute[1], ...parts, namespaceURI: null, value,
            source: span(start + attribute.index, start + index) })
          if (attribute[1] === 'xmlns') environment.set('', value)
          else if (parts.prefix === 'xmlns') environment.set(parts.localName, value)
        }
        for (const attribute of attributes) attribute.namespaceURI =
          attribute.name === 'xmlns' || attribute.prefix === 'xmlns' ? XMLNS :
            attribute.prefix ? environment.get(attribute.prefix) ?? null : null
        const parts = qname(name)
        const element = append({ kind: 'element', name, ...parts,
          namespaceURI: environment.get(parts.prefix) ?? null,
          namespaceContext: Object.fromEntries(environment), attributes, children: [],
          source: span(start, cursor), openSource: span(start, cursor) })
        if (!/\/\s*>$/u.test(raw)) stack.push({ node: element, namespaces: environment })
        expanded.push(raw)
        continue
      }
      const next = text.indexOf('<', cursor)
      const end = next < 0 ? text.length : next
      const raw = text.slice(cursor, end)
      const entityPattern = /&([A-Za-z_:][A-Za-z0-9_.:-]*);/gu
      let previous = 0
      for (const match of raw.matchAll(entityPattern)) {
        if (Object.hasOwn(PREDEFINED, match[1])) continue
        if (match.index > previous) append({ kind: 'text', value: decode(raw.slice(previous, match.index), source, cursor + previous, false, version),
          source: span(cursor + previous, cursor + match.index) })
        expanded.push(raw.slice(previous, match.index))
        const declaration = entities.get(match[1])
        if (!declaration) fail(source, cursor + match.index, `Undeclared entity: ${match[1]}`)
        const reference = append({ kind: 'entity-reference', name: match[1], children: [],
          declaration: declaration.declaration, targetSourceId: declaration.target.id,
          source: span(cursor + match.index, cursor + match.index + match[0].length) })
        const occurrence = parse(declaration.target, new Map(namespaces()), entities,
          [...inclusion, reference.id], [...activeFiles, source.id], true, version)
        reference.children = occurrence.roots
        expanded.push(occurrence.expanded)
        previous = match.index + match[0].length
      }
      if (previous < raw.length) append({ kind: 'text', value: decode(raw.slice(previous), source, cursor + previous, false, version),
        source: span(cursor + previous, end) })
      expanded.push(raw.slice(previous))
      cursor = end
    }
    if (stack.length) fail(source, text.length, 'Unclosed XML element')
    return { roots, expanded: expanded.join('') }
  }

  for (const source of sources) {
    if (!['module', 'example', 'compiler'].includes(source.kind) && !(source.kind === 'language' && !source.upstreamPath.startsWith('support/') && /\.(?:xsd|sch|xsl)$/u.test(source.upstreamPath))) continue
    const parsed = parse(source, new Map([['xml', XML]]), new Map())
    const validation = new SaxesParser({ xmlns: true, fileName: source.upstreamPath })
    validation.write(parsed.expanded).close()
    documents.push({ sourceId: source.id, roots: parsed.roots })
  }
  return { sources, nodes, documents }
}
