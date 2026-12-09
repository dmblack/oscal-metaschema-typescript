/** @file Executes installed runtime exports in an isolated process and audits every retained source identity. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
/** The caller provides one installed package at a time so module caches cannot retain unrelated graph copies. */
const packageName = process.argv[2]
const directory = join(process.cwd(), 'node_modules', packageName)
const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
const helpers = await import(packageName)
const graphs = new Map()
let imports = 0
for (const row of manifest.declarations) {
  const { metadata } = await import(`${packageName}/${row.tag}/${row.model}`)
  const graph = metadata.graph
  assert.equal(metadata.tag, row.tag)
  assert.equal(metadata.model, row.model)
  assert.equal(metadata.schema.sha256, row.sourceSha256)
  assert.equal(graph.formatVersion, helpers.metadataFormatVersion)
  assert.ok(metadata.moduleIds.includes(metadata.rootModuleId))
  assert.ok(metadata.rootDefinitionIds.length > 0)
  for (const id of metadata.rootDefinitionIds) assert.ok(helpers.getDefinition(graph, id).mappings.some(/** Tests the current entry against mapping.kind === 'root-name'. @param mapping Input for this callback. @returns Callback result for the stated operation. */ (mapping) => mapping.kind === 'root-name'))
  const bytes = await readFile(join(directory, row.schemaPath))
  assert.equal(createHash('sha256').update(bytes).digest('hex'), row.sourceSha256)
  if (graphs.has(row.tag)) assert.equal(graph, graphs.get(row.tag))
  else {
    graphs.set(row.tag, graph)
    for (const source of graph.sources) assert.equal(createHash('sha256').update(source.text).digest('hex'), source.sha256)
    assert.equal(graph.coverage.nodes.length, graph.nodes.length)
    for (const occurrence of graph.occurrences) assert.equal(helpers.getDefinition(graph, occurrence.definitionId).kind, occurrence.kind)
    for (const constraint of graph.constraints) {
      const node = helpers.getXmlNode(graph, constraint.nodeId)
      assert.equal(node.kind, 'element')
      assert.equal(node.localName, constraint.kind)
      assert.match(helpers.getSourceText(graph, node.openSource), new RegExp(`<${constraint.kind}\\b`, 'u'))
      assert.ok(helpers.locateSource(graph, node.source).startByte >= 0)
    }
    for (const reference of graph.references) assert.ok(reference.targetIds.length > 0)
    const direct = await import(`${packageName}/${row.tag}/metaschema`)
    assert.equal(direct.graph, graph)
  }
  imports += 1
}
process.stdout.write(JSON.stringify({ imports, graphs: graphs.size }))
