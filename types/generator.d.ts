/** @file Reusable generator API: verified source inputs are separate from generated runtime packages. */
export { generateDeclaration, normalizeSchemaForTypeGeneration, schemaFileToTypeName } from 'oscal-typescript-generator';
export * from './metadata.js';
import type { MetaschemaGraph, ModelMetadata, SourceFile, XmlDocument, XmlNode, GeneratorProvenance, SchemaProvenance } from './metadata.js';
/** Describes verified UTF-8 acquisition resources before graph-local IDs are assigned. */
export type SourceInput = Omit<SourceFile, 'id'>;
/** Supplies a locked upstream release without network lookup during generation. */
export interface ReleaseInput {
  /** Exact stable OSCAL tag. */ tag: string;
  /** Pinned OSCAL source commit. */ sourceCommit: string;
  /** Verified module, entity and language inputs. */ files: SourceInput[];
  /** Pinned compiler acquisition metadata. */ compiler: object;
  /** Pinned framework acquisition metadata. */ framework: object;
}
/** Builds complete metadata without evaluating constraints. @param release Verified release. @returns Complete release graph. */
export declare function generateMetaschema(release: ReleaseInput): MetaschemaGraph;
/** Parses locked UTF-8 resources and expands only supplied general entities. @param inputs Verified resources. @returns Lossless source-linked XML occurrence graph. */
export declare function parseXmlSources(inputs: SourceInput[]): { sources: SourceFile[]; nodes: XmlNode[]; documents: XmlDocument[] };
/** Selects an exact model entry point. @param graph Release graph. @param schema Verified schema identity. @param generator Reproducible implementation identity. @returns Model view sharing graph. */
export declare function createModelMetadata(graph: MetaschemaGraph, schema: SchemaProvenance & { /** Exact tag. */ tag: string; /** Published model key. */ model: string }, generator: GeneratorProvenance): ModelMetadata;
/** Reads and verifies all locked sources offline. @param options Explicit checkout and optional lock path. @returns Verified source inventory. */
export declare function loadSources(options: { /** Checkout root. */ root: string; /** Relative acquisition lock. */ lockPath?: string }): Promise<{ /** Canonical acquisition lock. */ lock: object; /** Exact lock digest. */ lockSha256: string; /** Verified upstream schemas. */ schemas: (SchemaProvenance & { /** Tag. */ tag: string; /** Model. */ model: string; /** Original JSON text. */ schemaText: string })[]; /** Original notices. */ notices: { /** Tag. */ tag: string; /** Original text. */ text: string }[]; /** Verified enrichment releases. */ enrichedReleases: ReleaseInput[] }>;
/** Hashes exact UTF-8 text or bytes. @param value Input bytes or string. @returns Hexadecimal SHA-256. */
export declare function sha256(value: string | Uint8Array): string;
/** Canonically serializes JSON-compatible inputs. @param value Serializable data. @returns Deterministic JSON and final newline. */
export declare function canonicalJson(value: object): string;
