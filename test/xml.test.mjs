/** @file Verifies XML fidelity, entity occurrence identity and fail-closed locked-resource resolution. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { parseXmlSources } from '../src/xml.mjs'
import { getSourceText, locateSource } from '../src/runtime.mjs'
import { sha256 } from '../src/sources.mjs'
/** @param {string} path Locked relative path. @param {string} text Original UTF-8 text. @param {string} kind Resource category. @returns {object} Exact synthetic source identity. */
export function source(path, text, kind = 'module') {
  return { repository: 'https://github.com/usnistgov/OSCAL', commit: 'a'.repeat(40), upstreamPath: path,
    url: `https://example.invalid/${path}`, sha256: sha256(text), kind, text }
}

test('repeated nested entities inherit occurrence namespaces and preserve mixed lexical contexts', /** Verifies repeated nested entities inherit occurrence namespaces and preserve mixed lexical contexts.  @returns Callback result for the stated operation. */ () => {
  const module = source('src/root.xml', '<!DOCTYPE root [<!ENTITY outer SYSTEM "outer.ent"><!ENTITY inner SYSTEM "inner.ent">]><root><!-- &outer; --><![CDATA[&outer;]]><?note &outer;?><a xmlns="urn:a" xmlns:q="urn:first">&outer;</a><b xmlns="urn:b" xmlns:q="urn:second">&outer;</b></root>')
  const graph = parseXmlSources([module, source('src/outer.ent', '<q:item plain="x">before&inner;after</q:item>', 'entity'), source('src/inner.ent', '<child/>', 'entity')])
  const refs = graph.nodes.filter(/** Tests the current entry against node.kind === 'entity-reference'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'entity-reference')
  assert.equal(refs.length, 4)
  const items = graph.nodes.filter(/** Tests the current entry against node.kind === 'element' && node.localName === 'item'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'element' && node.localName === 'item')
  assert.deepEqual(items.map(/** Projects the current entry as node.namespaceURI. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.namespaceURI), ['urn:first', 'urn:second'])
  assert.notEqual(items[0].id, items[1].id)
  assert.equal(items[0].source.sourceId, items[1].source.sourceId)
  assert.equal(items[0].attributes[0].namespaceURI, null)
  const children = graph.nodes.filter(/** Tests the current entry against node.kind === 'element' && node.localName === 'child'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'element' && node.localName === 'child')
  assert.deepEqual(children.map(/** Projects the current entry as node.namespaceURI. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.namespaceURI), ['urn:a', 'urn:b'])
  assert.ok(children.every(/** Tests the current entry against node.inclusion.length === 2. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.inclusion.length === 2))
  for (const ref of refs) assert.equal(getSourceText(graph, ref.source), `&${ref.name};`)
  assert.ok(graph.nodes.some(/** Tests the current entry against node.kind === 'comment' && node.value.includes('&outer;'). @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'comment' && node.value.includes('&outer;')))
  assert.ok(graph.nodes.some(/** Tests the current entry against node.kind === 'cdata' && node.value === '&outer;'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'cdata' && node.value === '&outer;'))
  assert.ok(graph.nodes.some(/** Tests the current entry against node.kind === 'processing-instruction' && node.value.includes('&outer;'). @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'processing-instruction' && node.value.includes('&outer;')))
})

test('original UTF-8 bytes, CRLF and decoded attribute values have distinct exact provenance', /** Verifies original UTF-8 bytes, CRLF and decoded attribute values have distinct exact provenance.  @returns Callback result for the stated operation. */ () => {
  const text = '\uFEFF<?xml version="1.0" encoding="UTF-8"?>\r\n<root>😀\r\n  <item value="a&#xA;b"/>\r\n</root>'
  const graph = parseXmlSources([source('root.xml', text)])
  const item = graph.nodes.find(/** Tests the current entry against node.kind === 'element' && node.localName === 'item'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'element' && node.localName === 'item')
  assert.equal(item.attributes[0].value, 'a\nb')
  assert.equal(getSourceText(graph, item.source), '<item value="a&#xA;b"/>')
  const location = locateSource(graph, item.source)
  assert.equal(location.startByte, Buffer.byteLength(text.slice(0, item.source.start)))
  assert.equal(location.line, 3)
  assert.equal(location.column, 3)
  assert.equal(sha256(graph.sources[0].text), sha256(Buffer.from(text)))
})

test('external entity UTF-8 signature and text declaration remain sourced without becoming replacement text', /** Verifies external entity UTF-8 signature and text declaration remain sourced without becoming replacement text.  @returns Callback result for the stated operation. */ () => {
  const graph = parseXmlSources([source('root.xml', '<!DOCTYPE root [<!ENTITY e SYSTEM "part.ent">]><root>&e;</root>'), source('part.ent', '\uFEFF<?xml encoding="UTF-8"?><item/>', 'entity')])
  assert.ok(graph.nodes.some(/** Tests the current entry against node.kind === 'declaration' && node.inclusion.length === 1. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'declaration' && node.inclusion.length === 1))
  assert.equal(graph.nodes.filter(/** Tests the current entry against node.kind === 'element'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'element').length, 2)
})

/** Unsupported DTD forms must produce explicit diagnostics instead of incomplete source projections. */
for (const [name, text, pattern] of [
  ['unlocked entity', '<!DOCTYPE root [<!ENTITY e SYSTEM "missing.ent">]><root>&e;</root>', /not locked/u],
  ['undeclared entity', '<root>&missing;</root>', /Undeclared entity/u],
  ['external subset', '<!DOCTYPE root SYSTEM "external.dtd"><root/>', /External DTD subsets/u],
  ['internal general entity', '<!DOCTYPE root [<!ENTITY e "hidden">]><root>&e;</root>', /Only locked external/u],
  ['parameter entity', '<!DOCTYPE root [<!ENTITY % p SYSTEM "part.ent">%p;]><root/>', /Only locked external|Unsupported DTD/u],
  ['unparsed entity', '<!DOCTYPE root [<!ENTITY e SYSTEM "part.ent" NDATA xml>]><root/>', /Only locked external/u],
  ['non-UTF-8 declaration', '<?xml version="1.0" encoding="ISO-8859-1"?><root/>', /Only XML encoded as UTF-8/u],
  ['duplicate expanded attribute', '<root xmlns:a="urn:x" xmlns:b="urn:x" a:id="1" b:id="2"/>', /duplicate attribute/iu]
]) test(`rejects ${name}`, /** Verifies rejects ${name}.  @returns Callback result for the stated operation. */ () => assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => parseXmlSources([source('root.xml', text)]), pattern))

test('recursive entity expansion and source digest drift fail before successful generation', /** Verifies recursive entity expansion and source digest drift fail before successful generation.  @returns Callback result for the stated operation. */ () => {
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => parseXmlSources([source('root.xml', '<!DOCTYPE root [<!ENTITY e SYSTEM "part.ent">]><root>&e;</root>'), source('part.ent', '&e;', 'entity')]), /Recursive/u)
  const input = source('root.xml', '<root/>')
  input.text = '<changed/>'
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => parseXmlSources([input]), /digest differs/u)
})

test('malformed or misplaced external text declarations cannot be hidden by expansion',
  /** @returns {void} Asserts that removing validation-only text declarations never conceals malformed input. */
  () => {
    const root = source('root.xml', '<!DOCTYPE root [<!ENTITY e SYSTEM "part.ent">]><root>&e;</root>')
    for (const text of ['<?xml version="1.0"?><item/>', '<item/><?xml encoding="UTF-8"?>', '<?xml encoding="UTF-8" unexpected="x"?><item/>'])
      assert.throws(
        /** @returns {object} Attempts parsing an invalid external entity header, which must fail. */
        () => parseXmlSources([root, source('part.ent', text, 'entity')]), /Malformed external entity text declaration/u)
  })
