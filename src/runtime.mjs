/** @file Dependency-free graph navigation helpers shipped with every generated distribution. */
/** Per-graph caches avoid repeated linear scans without retaining graphs after consumers release them. */
const indices = new WeakMap()
/** @param {object} graph Release graph. @param {string} category Indexed record array. @param {string} id Record identity. @returns {object} Exact retained record, or a deterministic error. */
function lookup(graph, category, id) {
  if (!indices.has(graph)) indices.set(graph, new Map())
  const cached = indices.get(graph)
  if (!cached.has(category)) cached.set(category, new Map(graph[category].map(/** Projects the current entry as [record.id, record]. @param record Input for this callback. @returns Callback result for the stated operation. */ (record) => [record.id, record])))
  const found = cached.get(category).get(id)
  if (!found) throw new Error(`Unknown ${category} identity: ${id}`)
  return found
}
/** @param {object} graph Release graph. @param {string} sourceId Source identity. @returns {object} Original locked input. */
export function getSourceFile(graph, sourceId) { return lookup(graph, 'sources', sourceId) }
/** @param {object} graph Release graph. @param {string} nodeId Occurrence ID. @returns {object} Retained XML occurrence. */
export function getXmlNode(graph, nodeId) { return lookup(graph, 'nodes', nodeId) }
/** @param {object} graph Release graph. @param {string} definitionId Definition ID. @returns {object} Resolved definition. */
export function getDefinition(graph, definitionId) { return lookup(graph, 'definitions', definitionId) }
/** @param {object} graph Release graph. @param {object} span Original end-exclusive UTF-16 range. @returns {object} Validated source identity. */
function sourceForSpan(graph, span) {
  const source = getSourceFile(graph, span.sourceId)
  if (!Number.isInteger(span.start) || !Number.isInteger(span.end) || span.start < 0 || span.end < span.start || span.end > source.text.length) throw new Error('Invalid source span')
  for (const offset of [span.start, span.end])
    if (offset > 0 && offset < source.text.length && /[\uD800-\uDBFF]/u.test(source.text[offset - 1]) && /[\uDC00-\uDFFF]/u.test(source.text[offset])) throw new Error('Source span splits a UTF-16 surrogate pair')
  return source
}
/** @param {object} graph Release graph. @param {object} span Original source range. @returns {string} Unchanged original source text. */
export function getSourceText(graph, span) { return sourceForSpan(graph, span).text.slice(span.start, span.end) }
/** @param {object} graph Release graph. @param {object} span Original source range. @returns {object} Repository provenance, byte range and one-based line/column coordinates. */
export function locateSource(graph, span) {
  const source = sourceForSpan(graph, span)
  const before = source.text.slice(0, span.start)
  const lines = before.split(/\r\n|\r|\n/u)
  const encoder = new TextEncoder()
  return { repository: source.repository, commit: source.commit, path: source.upstreamPath, url: source.url, sha256: source.sha256,
    startByte: encoder.encode(before).length, endByte: encoder.encode(source.text.slice(0, span.end)).length,
    line: lines.length, column: lines[lines.length - 1].length + 1 }
}
