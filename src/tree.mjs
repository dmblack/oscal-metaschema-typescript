/** @file Navigates the retained XML graph without flattening entity or namespace provenance. */
/** @param {object} node Element. @param {string} name Unqualified attribute. @returns {string|undefined} Declared value, including an empty value. */
export function attr(node, name) { return node.attributes?.find(/** Tests the current entry against item.namespaceURI === null && item.localName === name. @param item Input for this callback. @returns Callback result for the stated operation. */ (item) => item.namespaceURI === null && item.localName === name)?.value }
/** @param {object} graph Flat XML graph. @returns {Map<string,object>} Occurrence lookup. */
export function nodeIndex(graph) { return new Map(graph.nodes.map(/** Projects the current entry as [node.id, node]. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => [node.id, node])) }
/** @param {Map<string,object>} index Node lookup. @param {object} node Container. @returns {object[]} Element children, transparently expanding entity references. */
export function elements(index, node) {
  return (node.children ?? []).flatMap(/** Projects each input entry into the source-linked output representation. @param id Input for this callback. @returns Callback result for the stated operation. */ (id) => {
    const child = index.get(id)
    return child.kind === 'entity-reference' ? elements(index, child) : child.kind === 'element' ? [child] : []
  })
}
/** @param {Map<string,object>} index Node lookup. @param {object} node Subtree. @returns {string} Ordered textual content for names and scalar directives only. */
export function textContent(index, node) {
  if (node.kind === 'text' || node.kind === 'cdata') return node.value
  return (node.children ?? []).map(/** Projects the current entry as textContent(index, index.get(id)). @param id Input for this callback. @returns Callback result for the stated operation. */ (id) => textContent(index, index.get(id))).join('')
}
/** @param {Map<string,object>} index Node lookup. @param {object} node Subtree root. @returns {object[]} Descendant elements in source order. */
export function descendants(index, node) { return elements(index, node).flatMap(/** Projects the current entry as [child, ...descendants(index, child)]. @param child Input for this callback. @returns Callback result for the stated operation. */ (child) => [child, ...descendants(index, child)]) }
/** @param {object} node Namespace-aware node or attribute. @returns {string} Collision-free expanded name. */
export function expandedName(node) { return node.namespaceURI ? `{${node.namespaceURI}}${node.localName}` : node.localName }
