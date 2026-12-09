/** @file Verifies declaration-position defaults and grammar composition independently of OSCAL fixtures. */
import assert from 'node:assert/strict'
import test from 'node:test'
import { parseXmlSources } from '../src/xml.mjs'
import { compileGrammar } from '../src/grammar.mjs'
import { elements, nodeIndex } from '../src/tree.mjs'
import { sha256 } from '../src/sources.mjs'
/** @param {string} text XML resource. @param {string} kind Source class. @param {string} path Exact original path. @returns {object} Source fixture with correct digest. */
function source(text, kind, path) { return { text, kind, upstreamPath: path, repository: 'https://github.com/usnistgov/metaschema', commit: 'b'.repeat(40), url: `https://example.invalid/${path}`, sha256: sha256(text) } }
/** @param {string} body Exact XSD content. @param {string} xml Instance content. @returns {object} Applied grammar and graph. */
function apply(body, xml) {
  const graph = parseXmlSources([source(`<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema" xmlns="urn:test" targetNamespace="urn:test" elementFormDefault="qualified">${body}</xs:schema>`, 'language', 'schema/xml/metaschema.xsd'), source(xml, 'module', 'root.xml')])
  const index = nodeIndex(graph)
  const root = graph.documents.map(/** Projects the current entry as elements(index, { children: document.roots })[0]. @param document Input for this callback. @returns Callback result for the stated operation. */ (document) => elements(index, { children: document.roots })[0]).find(/** Tests the current entry against node.localName === 'METASCHEMA'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.localName === 'METASCHEMA')
  const grammar = compileGrammar(graph)
  grammar.apply(root)
  return { graph, grammar }
}

test('identically named children get the defaults of their actual sequence declaration', /** Verifies identically named children get the defaults of their actual sequence declaration.  @returns Callback result for the stated operation. */ () => {
  const { graph, grammar } = apply('<xs:element name="METASCHEMA"><xs:complexType><xs:sequence><xs:element name="item"><xs:complexType><xs:attribute name="mode" default="first"/></xs:complexType></xs:element><xs:element name="item"><xs:complexType><xs:attribute name="mode" default="second"/></xs:complexType></xs:element></xs:sequence></xs:complexType></xs:element>', '<METASCHEMA xmlns="urn:test"><item/><item/></METASCHEMA>')
  const items = graph.nodes.filter(/** Tests the current entry against node.kind === 'element' && node.namespaceURI === 'urn:test' && node.localName === 'item'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'element' && node.namespaceURI === 'urn:test' && node.localName === 'item')
  assert.deepEqual(items.map(/** Projects the current entry as grammar.applications.get(node.id).attributes.mode.value. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => grammar.applications.get(node.id).attributes.mode.value), ['first', 'second'])
  assert.ok(items.every(/** Tests the current entry against grammar.applications.get(node.id).attributes.mode.origin === 'grammar-default'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => grammar.applications.get(node.id).attributes.mode.origin === 'grammar-default'))
})

test('attribute groups and extension inheritance retain exact default suppliers and explicit empty overrides', /** Verifies attribute groups and extension inheritance retain exact default suppliers and explicit empty overrides.  @returns Callback result for the stated operation. */ () => {
  const { graph, grammar } = apply('<xs:attributeGroup name="Flags"><xs:attribute name="mode" default="base"/></xs:attributeGroup><xs:complexType name="Base"><xs:attributeGroup ref="Flags"/></xs:complexType><xs:complexType name="Derived"><xs:complexContent><xs:extension base="Base"><xs:attribute name="fixed" fixed="value"/></xs:extension></xs:complexContent></xs:complexType><xs:element name="METASCHEMA" type="Derived"/>', '<METASCHEMA xmlns="urn:test" mode=""/>')
  const root = graph.nodes.find(/** Tests the current entry against node.kind === 'element' && node.localName === 'METASCHEMA'. @param node Input for this callback. @returns Callback result for the stated operation. */ (node) => node.kind === 'element' && node.localName === 'METASCHEMA')
  const attrs = grammar.applications.get(root.id).attributes
  assert.equal(attrs.mode.value, '')
  assert.equal(attrs.mode.origin, 'declared')
  assert.equal(attrs.fixed.value, 'value')
  assert.equal(attrs.fixed.origin, 'grammar-fixed')
  assert.notEqual(attrs.fixed.source.sourceId, attrs.mode.source.sourceId)
})

test('ambiguous declarations and invalid source child sequences are rejected', /** Verifies ambiguous declarations and invalid source child sequences are rejected.  @returns Callback result for the stated operation. */ () => {
  const body = '<xs:element name="METASCHEMA"><xs:complexType><xs:sequence><xs:element name="item" minOccurs="0"/><xs:element name="item" minOccurs="0"/></xs:sequence></xs:complexType></xs:element>'
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => apply(body, '<METASCHEMA xmlns="urn:test"><item/></METASCHEMA>'), /Ambiguous/u)
  assert.throws(/** Executes the failing operation whose diagnostic is asserted by this test.  @returns Callback result for the stated operation. */ () => apply(body, '<METASCHEMA xmlns="urn:test"><other/></METASCHEMA>'), /does not match/u)
})
