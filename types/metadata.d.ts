/** @file Public, source-linked OSCAL Metaschema metadata contract. */
/** Represents a complete JSON value, including arbitrary schema keywords. */
export type JsonValue = null | boolean | number | string | JsonValue[] | { [key: string]: JsonValue };
/** Identifies an unchanged, UTF-8 acquisition input. */
export interface SourceFile {
  /** Stable graph-local source identifier. */ id: string;
  /** Locked resource classification. */ kind: 'module' | 'example' | 'entity' | 'language' | 'compiler' | 'datatype-json' | 'notice';
  /** Authoritative repository URL. */ repository: string;
  /** Exact upstream commit. */ commit: string;
  /** Repository-relative original path. */ upstreamPath: string;
  /** Immutable retrieval URL. */ url: string;
  /** Digest of original UTF-8 bytes, including any BOM. */ sha256: string;
  /** Original text, with original whitespace and line endings. */ text: string;
}
/** Locates an end-exclusive range in original UTF-16 code units. */
export interface SourceSpan {
  /** Source identity. */ sourceId: string;
  /** Inclusive character offset. */ start: number;
  /** Exclusive character offset. */ end: number;
}
/** Retains an ordered, namespace-resolved XML attribute. */
export interface XmlAttribute {
  /** Original qualified name. */ name: string;
  /** Original prefix, or empty string. */ prefix: string;
  /** Local name. */ localName: string;
  /** Expanded namespace; unprefixed attributes have no namespace. */ namespaceURI: string | null;
  /** XML-normalized value; source retains lexical spelling. */ value: string;
  /** Complete attribute syntax span. */ source: SourceSpan;
}
/** Supplies occurrence identity and external-entity inclusion ancestry. */
export interface XmlNodeBase {
  /** Stable occurrence identifier. */ id: string;
  /** Exact original source syntax. */ source: SourceSpan;
  /** Enclosing entity-reference occurrence IDs, outermost first. */ inclusion: string[];
}
/** Preserves an XML element and its source-ordered mixed content. */
export interface XmlElementNode extends XmlNodeBase {
  /** Element discriminator. */ kind: 'element';
  /** Original qualified name. */ name: string;
  /** Original prefix, or empty string. */ prefix: string;
  /** Local name. */ localName: string;
  /** Expanded element namespace. */ namespaceURI: string | null;
  /** Effective prefix bindings at this occurrence. */ namespaceContext: Record<string, string>;
  /** Ordered attributes, including xmlns declarations. */ attributes: XmlAttribute[];
  /** Ordered child IDs, including lexical and entity-reference nodes. */ children: string[];
  /** Opening or self-closing tag syntax. */ openSource: SourceSpan;
  /** Closing tag syntax, absent for self-closing elements. */ closeSource?: SourceSpan;
}
/** Preserves lexical XML constructs separately from semantic elements. */
export interface XmlValueNode extends XmlNodeBase {
  /** Lexical node discriminator. */ kind: 'text' | 'cdata' | 'comment' | 'doctype' | 'declaration' | 'processing-instruction';
  /** Parsed value; raw spelling remains in its source span. */ value: string;
  /** Processing-instruction target, where applicable. */ target?: string;
}
/** Preserves one entity invocation and its separately sourced expansion. */
export interface XmlEntityReferenceNode extends XmlNodeBase {
  /** Entity occurrence discriminator. */ kind: 'entity-reference';
  /** Declared entity name. */ name: string;
  /** Declaration syntax in the including module's DTD. */ declaration: SourceSpan;
  /** Locked target source identity. */ targetSourceId: string;
  /** Ordered expanded child IDs, unique to this invocation. */ children: string[];
}
/** Discriminated complete XML occurrence representation. */
export type XmlNode = XmlElementNode | XmlValueNode | XmlEntityReferenceNode;
/** Records top-level XML nodes without dropping declarations or comments. */
export interface XmlDocument {
  /** Original document source. */ sourceId: string;
  /** Source-ordered top-level node IDs. */ roots: string[];
}
/** Distinguishes declarations, grammar-supplied values and reference inheritance. */
export interface Fact {
  /** Lexical value, without numeric or expression coercion. */ value: string;
  /** Mechanism establishing applicability. */ origin: 'declared' | 'grammar-default' | 'grammar-fixed' | 'definition';
  /** Origin before inheritance through a definition reference. */ inheritedOrigin?: 'declared' | 'grammar-default' | 'grammar-fixed' | 'definition';
  /** Exact supplying attribute or rule syntax. */ source: SourceSpan;
  /** Supplying XML occurrence or grammar rule. */ nodeId: string;
}
/** Links documentation to complete ordered XML subtrees. */
export interface Documentation {
  /** Formal-name elements. */ formalNames: string[];
  /** Description elements. */ descriptions: string[];
  /** Remarks elements. */ remarks: string[];
  /** Complete examples, including arbitrary payloads. */ examples: string[];
}
/** Preserves namespaced properties and every original property attribute. */
export interface Property {
  /** Property element ID. */ nodeId: string;
  /** Property name fact. */ name: Fact | null;
  /** Declared or grammar-default property namespace. */ namespace: Fact | null;
  /** Property value fact. */ value: Fact | null;
  /** Full effective attributes, keyed by expanded name. */ attributes: Record<string, Fact>;
}
/** Preserves explicit XML/JSON naming, grouping and value-key directives. */
export interface Mapping {
  /** Serialization directive. */ kind: 'root-name' | 'use-name' | 'group-as' | 'json-key' | 'json-value-key' | 'json-value-key-flag';
  /** Original directive element. */ nodeId: string;
  /** Complete ordered textual value. */ value: string;
  /** Declared and grammar-supplied directive attributes. */ attributes: Record<string, Fact>;
}
/** Supplies common semantic identity, context, annotations and provenance. */
export interface SemanticRecord {
  /** Stable semantic-record ID. */ id: string;
  /** Governing XML occurrence. */ nodeId: string;
  /** Containing production module. */ moduleId: string;
  /** Lexical containing definition, or null at module scope. */ ownerDefinitionId: string | null;
  /** Declared and applicable grammar attributes, keyed by expanded name. */ attributes: Record<string, Fact>;
  /** Context-selected XSD element declaration. */ grammarRuleNodeId: string | null;
  /** Complete documentation subtree links. */ documentation: Documentation;
  /** Ordered namespaced properties. */ properties: Property[];
  /** Ordered serialization directives. */ mappings: Mapping[];
}
/** Links scalar module identity content to original syntax. */
export interface Scalar {
  /** Ordered text value. */ value: string;
  /** Original scalar element. */ nodeId: string;
  /** Exact syntax span. */ source: SourceSpan;
}
/** Describes a complete production Metaschema module. */
export interface Module extends SemanticRecord {
  /** Original module source. */ sourceId: string;
  /** Human-readable schema name. */ name: Scalar | null;
  /** Declared schema version. */ version: Scalar | null;
  /** Declared short name. */ shortName: Scalar;
  /** XML instance namespace. */ namespace: Scalar;
  /** JSON schema base URI. */ jsonBaseUri: Scalar | null;
  /** Ordered import edge IDs. */ importIds: string[];
  /** All definitions, including inline and unreachable definitions. */ definitionIds: string[];
  /** Root definitions declared directly in this module. */ rootDefinitionIds: string[];
  /** Complete import closure, starting with this module. */ moduleIds: string[];
  /** Effective module reference bindings, keyed by kind:name after ordered import shadowing. */ definitionBindings: Record<string, string>;
  /** Definitions exported through this module, excluding local and inline declarations. */ exportedDefinitionIds: string[];
}
/** Preserves occurrence bounds as independent source-backed lexical values. */
export interface Cardinality {
  /** Effective minimum, or null if the grammar establishes none. */ min: Fact | null;
  /** Effective maximum, retaining unbounded, or null if none. */ max: Fact | null;
}
/** Defines an assembly, field or flag independently of its use sites. */
export interface Definition extends SemanticRecord {
  /** Definition category. */ kind: 'assembly' | 'field' | 'flag';
  /** Exact declared name. */ name: string;
  /** Module visibility, or inline lexical ownership. */ scope: string | null;
  /** Effective declared or grammar-default datatype. */ datatype: Fact | null;
  /** Explicit default value, when supplied. */ defaultValue: Fact | null;
  /** Bounds declared on inline definitions, when applicable. */ cardinality: Cardinality;
  /** Nested model root, when present. */ modelGroupId: string | null;
  /** Ordered flag occurrence IDs. */ flagIds: string[];
  /** All owned constraint record IDs. */ constraintIds: string[];
  /** Original constraint containers, preserving their local application context. */ constraintSetIds: string[];
}
/** Resolves one definition use while retaining local overrides and provenance. */
export interface Occurrence extends SemanticRecord {
  /** Member category. */ kind: 'assembly' | 'field' | 'flag';
  /** Local name where explicitly provided. */ name?: string;
  /** Reference spelling, or null for an inline definition. */ ref: string | null;
  /** Exact resolved definition ID. */ definitionId: string;
  /** Applicable datatype with inheritance origin. */ datatype: Fact | null;
  /** Applicable default with inheritance origin. */ defaultValue: Fact | null;
  /** Context-specific occurrence limits. */ cardinality: Cardinality;
}
/** Preserves composition and member order without flattening choices. */
export interface ModelGroup extends SemanticRecord {
  /** Composition operator. */ kind: 'model' | 'choice' | 'sequence' | 'any';
  /** Ordered occurrence or nested group IDs. */ children: string[];
  /** Bounds when supplied by this grammar. */ cardinality: Cardinality;
}
/** Enumerates all constraint constructs used by the supported historical sources. */
export type ConstraintKind = 'allowed-values' | 'expect' | 'has-cardinality' | 'index' | 'index-has-key' | 'is-unique' | 'matches' | 'require';
/** Preserves each complete constraint member, including enumeration and key fields. */
export interface ConstraintMember {
  /** Original child construct name. */ kind: string;
  /** Exact XML child. */ nodeId: string;
  /** Full applicable attributes. */ attributes: Record<string, Fact>;
  /** Ordered complete mixed-content child IDs. */ children: string[];
  /** Convenience text; the XML subtree remains authoritative. */ text: string;
}
/** Retains an expression without claiming to evaluate its language or dynamic context. */
export interface Expression {
  /** Expression attribute category. */ name: 'target' | 'test' | 'when';
  /** Exact declared or grammar-supplied expression. */ fact: Fact;
  /** Owning XML element. */ nodeId: string;
  /** Prefix bindings required by downstream interpreters. */ namespaceContext: Record<string, string>;
}
/** Retains complete constraints for downstream validators. */
export interface Constraint extends SemanticRecord {
  /** Exact containing constraint set. */ constraintSetId: string;
  /** Constraint construct. */ kind: ConstraintKind;
  /** Enclosing constraint, if nested. */ parentConstraintId: string | null;
  /** Original ordered XML children. */ children: string[];
  /** Complete original namespace environment. */ namespaceContext: Record<string, string>;
  /** Structured complete child constructs. */ members: ConstraintMember[];
  /** Preserved expression facts and namespaces. */ expressions: Expression[];
}
/** Preserves a constraint container's annotations and exact definition or use-site owner. */
export interface ConstraintSet extends SemanticRecord {
  /** Owning definition, occurrence or module record. */ ownerRecordId: string;
  /** Source-ordered top-level constraint IDs; nested require children retain parent links. */ constraintIds: string[];
}
/** Describes an exact locked module-import edge. */
export interface Import {
  /** Stable edge identity. */ id: string;
  /** Importing module. */ sourceModuleId: string;
  /** Resolved imported module. */ targetModuleId: string;
  /** Original relative URI spelling. */ href: string;
  /** Import source element. */ nodeId: string;
  /** Complete import attributes. */ attributes: Record<string, Fact>;
}
/** Links explicit structural references and preserves index-name candidates. */
export interface Reference {
  /** Reference mechanism; index dynamic scope remains downstream work. */ kind: 'definition' | 'flag' | 'index';
  /** Referring element. */ nodeId: string;
  /** Referring attribute. */ attribute: string;
  /** Exact lexical reference. */ value: string;
  /** Resolved target, or context-dependent index candidates. */ targetIds: string[];
}
/** Identifies an allowed Metaschema datatype name in the pinned grammar. */
export interface DataTypeDeclaration {
  /** Lexical datatype name, including historical aliases. */ name: string;
  /** Original XSD enumeration. */ nodeId: string;
  /** Governing datatype-name grammar. */ category: string;
}
/** Preserves a complete XML datatype declaration and facet locations. */
export interface XmlDataType {
  /** Distinguishes actual schema types from historical references to XML Schema builtins. */ declarationKind: 'type' | 'builtin-inventory';
  /** Declared XSD datatype name. */ name: string;
  /** Full original declaration subtree. */ nodeId: string;
  /** Declared target namespace. */ namespace: string | null;
  /** Original restriction or extension base QName. */ base: string | null;
  /** Ordered restriction-facet node IDs. */ facets: string[];
}
/** Preserves a complete JSON datatype schema at an exact source pointer. */
export interface JsonDataType {
  /** Stable catalog identity. */ id: string;
  /** Original datatype key. */ name: string;
  /** Original JSON source. */ sourceId: string;
  /** RFC 6901 pointer. */ pointer: string;
  /** Complete schema value, with no keyword filtering. */ schema: JsonValue;
}
/** Collects authoritative datatype resources without inventing cross-dialect aliases. */
export interface DataTypeCatalog {
  /** All datatype names permitted by the exact grammar. */ declarations: DataTypeDeclaration[];
  /** XML serialization datatype declarations. */ xmlTypes: XmlDataType[];
  /** Complete JSON datatype definitions, when supplied upstream. */ jsonTypes: JsonDataType[];
  /** Literal and computed JSON mappings embedded in historical compiler sources. */ jsonMappings: JsonCompilerMapping[];
  /** Explicit datatype-name bindings, with no inferred modern aliases. */ bindings: DataTypeBinding[];
  /** Original compiler mapping rules, including computed behavior retained without evaluation. */ mappingRules: CompilerMappingRule[];
}
/** Preserves an operative literal JSON datatype schema from a pinned compiler rule. */
export interface JsonCompilerMapping {
  /** Stable mapping identity. */ id: string;
  /** Exact source datatype name. */ name: string;
  /** Complete supplying compiler subtree. */ nodeId: string;
  /** Distinguishes literal schemas from retained unevaluated constructors. */ form: 'literal' | 'computed';
  /** Complete literal JSON schema, or null for a computed rule. */ schema: JsonValue;
  /** Exact original computed constructor node IDs, without executing them. */ expressionNodeIds: string[];
}
/** Links lexical datatype names to declared XML/JSON representations and historical aliases. */
export interface DataTypeBinding {
  /** Permitted lexical datatype. */ name: string;
  /** Explicit table target, or unchanged lexical name when no table exists. */ targetName: string;
  /** Explicit preferred spelling for a deprecated name. */ preferredName: string | null;
  /** Original mapping-table entry, or null for direct name identity. */ mappingNodeId: string | null;
  /** XML declarations whose names match the explicit target. */ xmlTypeNodeIds: string[];
  /** Out-of-line JSON definitions whose names match the target. */ jsonTypeIds: string[];
  /** Source-backed literal or computed JSON representations. */ jsonMappingIds: string[];
}
/** Retains computed mapping behavior for tools that interpret the pinned compiler dialect. */
export interface CompilerMappingRule {
  /** Original complete rule subtree. */ nodeId: string;
  /** XSLT construct category. */ kind: string;
  /** Complete original rule attributes. */ attributes: Record<string, string>;
  /** Effective expression namespace bindings. */ namespaceContext: Record<string, string>;
}
/** Records the exact context-selected grammar declaration and attribute rules. */
export interface GrammarEntry {
  /** Original XSD element declaration. */ ruleNodeId: string;
  /** Declared element name. */ elementName: string;
  /** Named governing type, or null for an anonymous type. */ typeName: string | null;
  /** Effective default and fixed attribute facts. */ defaults: Record<string, Fact>;
  /** Applicable attribute-use node IDs. */ attributeRules: string[];
}
/** Collects all governing grammar declarations applied to production modules. */
export interface GrammarCatalog {
  /** Source-backed grammar entries. */ entries: GrammarEntry[];
}
/** Gives each retained XML occurrence a reviewable coverage classification. */
export interface NodeCoverage {
  /** Retained occurrence ID. */ nodeId: string;
  /** Why this occurrence is retained and how it is represented. */ classification: 'semantic' | 'semantic-detail' | 'documentation' | 'extension' | 'lexical' | 'language-resource' | 'upstream-example';
  /** Directly corresponding semantic record IDs. */ semanticIds: string[];
}
/** Inventories expanded names without conflating prefixes. */
export interface CoverageEntry {
  /** Local name. */ name: string;
  /** Expanded namespace. */ namespaceURI: string | null;
  /** All owning occurrence IDs. */ nodeIds: string[];
  /** Directly corresponding semantic IDs. */ semanticIds: string[];
}
/** Exposes generation coverage and a complete occurrence ledger. */
export interface Coverage {
  /** Exact named category counts. */ counts: Record<string, number>;
  /** Element inventory keyed by expanded name. */ elements: Record<string, CoverageEntry>;
  /** Attribute inventory keyed by expanded name. */ attributes: Record<string, CoverageEntry>;
  /** One classification for every retained XML occurrence. */ nodes: NodeCoverage[];
}
/** Contains a release's complete retained source and interpreted semantic graph. */
export interface MetaschemaGraph {
  /** Public representation format, independent of OSCAL and package versions. */ formatVersion: '1';
  /** Exact stable upstream OSCAL tag. */ tag: string;
  /** Immutable source text and acquisition identities. */ sources: SourceFile[];
  /** Complete flat XML occurrence graph. */ nodes: XmlNode[];
  /** Ordered source document roots. */ documents: XmlDocument[];
  /** All production modules. */ modules: Module[];
  /** Every production definition, including unused definitions. */ definitions: Definition[];
  /** All definition occurrences with resolved targets. */ occurrences: Occurrence[];
  /** Preserved composition trees. */ modelGroups: ModelGroup[];
  /** Complete constraints. */ constraints: Constraint[];
  /** Original annotated constraint containers. */ constraintSets: ConstraintSet[];
  /** Exact import edges. */ imports: Import[];
  /** Explicit references and name candidates. */ references: Reference[];
  /** Pinned datatype resources. */ datatypes: DataTypeCatalog;
  /** Governing language rules. */ grammar: GrammarCatalog;
  /** Complete source occurrence inventory. */ coverage: Coverage;
}
/** Records the original published NIST schema identity. */
export interface SchemaProvenance {
  /** Original asset URL. */ url: string;
  /** Original byte digest. */ sha256: string;
  /** Exact OSCAL source commit. */ sourceCommit: string;
  /** Original schema identifier. */ schemaId: string;
}
/** Records the pinned base generator and exact enrichment implementation inputs. */
export interface GeneratorProvenance {
  /** Enrichment generator repository. */ repository: string;
  /** Reviewed base generator identity. */ base: { /** Source repository. */ repository: string; /** Exact source commit. */ commit: string };
  /** Digest of the complete maintained implementation inventory. */ implementationSha256: string;
  /** Exact acquisition lock digest. */ sourceLockSha256: string;
  /** Exact generator dependency-lock digest. */ dependencyLockSha256: string;
  /** Actual Node runtime used for generation. */ nodeVersion: string;
}
/** Describes a model as a view over a release graph shared by its sibling models. */
export interface ModelMetadata {
  /** Exact upstream tag. */ tag: string;
  /** Published schema model key. */ model: string;
  /** Exact entry module. */ rootModuleId: string;
  /** Entry module and complete import closure. */ moduleIds: string[];
  /** Declared roots in that closure. */ rootDefinitionIds: string[];
  /** Original JSON Schema identity. */ schema: SchemaProvenance;
  /** Reproducible generator identity. */ generator: GeneratorProvenance;
  /** Complete release graph, shared within this package installation. */ graph: MetaschemaGraph;
}
/** Represents original byte coordinates and human-readable location. */
export interface SourceLocation {
  /** Exact source repository. */ repository: string;
  /** Exact source commit. */ commit: string;
  /** Original upstream path. */ path: string;
  /** Pinned source URL. */ url: string;
  /** Original byte digest. */ sha256: string;
  /** Inclusive UTF-8 byte offset. */ startByte: number;
  /** Exclusive UTF-8 byte offset. */ endByte: number;
  /** One-based original line. */ line: number;
  /** One-based UTF-16 column. */ column: number;
}
/** Returns an original source or throws for an unknown ID. @param graph Release graph. @param sourceId Source identity. @returns Original locked input. */
export declare function getSourceFile(graph: MetaschemaGraph, sourceId: string): SourceFile;
/** Returns one XML occurrence or throws for an unknown ID. @param graph Release graph. @param nodeId Occurrence ID. @returns Retained XML node. */
export declare function getXmlNode(graph: MetaschemaGraph, nodeId: string): XmlNode;
/** Returns a definition or throws for an unknown ID. @param graph Release graph. @param definitionId Definition ID. @returns Resolved definition. */
export declare function getDefinition(graph: MetaschemaGraph, definitionId: string): Definition;
/** Extracts unchanged source syntax. @param graph Release graph. @param span Original range. @returns Exact original substring. */
export declare function getSourceText(graph: MetaschemaGraph, span: SourceSpan): string;
/** Resolves a range to original UTF-8 coordinates. @param graph Release graph. @param span Original range. @returns Original byte and line location. */
export declare function locateSource(graph: MetaschemaGraph, span: SourceSpan): SourceLocation;
