/** @file Compiles a realistic reusable generator API consumer without Node ambient types. */
import { loadSources, generateDeclaration, generateMetaschema, createModelMetadata, parseXmlSources, getDefinition, getXmlNode, getSourceText, locateSource } from 'oscal-metaschema-typescript-generator';
import type { GeneratorProvenance, MetaschemaGraph, Constraint } from 'oscal-metaschema-typescript-generator';
/** Explicit caller-provided checkout and implementation identities. */
declare const checkout: string;
declare const provenance: GeneratorProvenance;
/** Verified acquisition output feeds both independently reusable generators. */
const input = await loadSources({ root: checkout });
const graph: MetaschemaGraph = generateMetaschema(input.enrichedReleases[0]);
const xml = parseXmlSources(input.enrichedReleases[0].files);
const model = createModelMetadata(graph, input.schemas[0], provenance);
const declaration = await generateDeclaration({ schemaText: input.schemas[0].schemaText, expectedSha256: input.schemas[0].sha256, sourceUrl: input.schemas[0].url, name: 'Document' });
/** Typed graph navigation retains discriminated XML nodes and complete constraints. */
const definition = getDefinition(model.graph, model.rootDefinitionIds[0]);
const node = getXmlNode(graph, definition.nodeId);
const constraints: Constraint[] = graph.constraints;
const original: string = getSourceText(graph, node.source);
const byteOffset: number = locateSource(graph, node.source).startByte;
const text: string = declaration.declaration;
const xmlCount: number = xml.nodes.length;
/** Metadata format and the model's exact upstream tag remain independent identities. */
const format: '1' = graph.formatVersion;
const tag: string = model.tag;
