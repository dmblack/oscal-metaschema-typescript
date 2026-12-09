<!-- @section Architecture @description Explains the authoritative data flow and completeness boundaries. -->
# Architecture and completeness

The library combines two independently reproducible projections of original NIST inputs. The pinned `oscal-typescript` generator produces document declarations from unmodified, verified JSON Schema text using a cloned compiler input. The enrichment generator reads the same release's original Metaschema modules, entity files, grammar/datatype resources and selected compiler mapping sources. Neither projection treats OSCAL Ops render descriptors as an authoritative model.

The generator's public functions are exported from `oscal-metaschema-typescript-generator`. Generated consumer distributions have no runtime dependencies and do not include the parser or generator.

<!-- @section Source representation @description Separates immutable input identities, lexical syntax, expansion occurrences and typed semantic records. -->
## Four linked representations

1. `sources` retain the exact original UTF-8 text, digest, commit, repository-relative path and retrieval URL. Re-encoding that text must reproduce the verified source bytes, including a UTF-8 BOM. Unused entity resources and original notices remain available.
2. `nodes` retain ordered namespace-aware XML syntax: elements, attributes, text, CDATA, comments, declarations, processing instructions, DOCTYPE and entity references. Every node has an original span. Saxes independently checks expanded XML well-formedness.
3. Each external entity use has its own reference node and expanded child occurrence IDs. Expanded children retain their entity-file spans and complete inclusion ancestry. Repeated uses share original source bytes while retaining different invocation contexts and namespace bindings.
4. Typed semantic arrays describe modules, imports, definitions, occurrences, composition groups, annotated constraint sets, complete constraints, explicit references, datatype resources and grammar rules. Every semantic record points back into the XML graph.

`SourceSpan` is an end-exclusive UTF-16 code-unit range. Original syntax is never reconstructed by serializing the parsed XML. Runtime helpers extract original slices and derive UTF-8 offsets and original line/column locations. Namespace URIs and local names establish identity; original prefix spellings and bindings remain preserved. Unprefixed attributes have no namespace.

Only locked relative external parsed general entities are resolved. Entity expansion is bounded and detects recursion. External DTD subsets, parameter entities, internal custom entity declarations and unparsed entities fail explicitly. XML 1.0 and 1.1 resources must be UTF-8. Normalization applies to parsed values and a validation clone, never to vendored bytes.

<!-- @section Semantic rules @description Explains historical defaults, scope, constraints and serialization metadata. -->
## Semantic interpretation

The pinned compiler and pinned language framework are separate identities. Later OSCAL releases pin `metaschema-xslt`, whose `support/metaschema` Git link identifies the corresponding grammar. Earlier releases use the grammar under `toolchains/xslt-M4/validate/`; later grammars live under `schema/xml/`. Both layouts are acquired explicitly.

A declaration-labelled grammar matcher resolves XSD groups, attribute groups, named/anonymous types, derivation and include closures. It matches immediate child sequences, retaining the selected declaration for every child. Defaults therefore come from the governing global, reference or inline rule, not an element-name lookup or a table of today's defaults. Unsupported grammar features and ambiguous declaration assignments fail explicitly. This structural interpreter is not an XSD datatype validator.

Each attribute `Fact` distinguishes `declared`, `grammar-default`, `grammar-fixed` and `definition` inheritance, retaining the determining rule or declaration span. Missing values remain null when the pinned grammar establishes no value. Explicit empty strings remain declared values.

Definition references resolve in their defining module's context. Module-local definitions are not exported, later imports take precedence over earlier imports, and a module's own declarations take precedence over imports. Inline declarations remain single-use definition/occurrence pairs rather than exported named definitions. Effective bindings and exported definition IDs are inspectable. These rules follow the [NIST module specification](https://pages.nist.gov/metaschema/specification/syntax/module/) and [inline definition specification](https://pages.nist.gov/metaschema/specification/syntax/inline-definitions/).

Models preserve nested choice/group membership and source order. Cardinalities stay on their actual use sites. Serialization metadata preserves root/use names, JSON keys/value keys, grouping directives, wrapper behavior and their effective attributes. Explicit serialization flag references link to their resolved flag occurrences.

All constraint forms encountered across the supported releases are retained: `allowed-values`, `expect`, `has-cardinality`, `index`, `index-has-key`, `is-unique`, `matches` and historical `require`. Nested conditions retain parent links. Full enum/key-field/message content, regexes, datatype names, targets, tests, conditions, severities, IDs, deprecation annotations and namespace environments remain available. Index-name links expose candidates; dynamic expression scope remains the downstream validator's responsibility.

Datatype catalogs preserve the exact grammar's permitted names, every named XSD type and complete restriction subtree, and complete original JSON datatype schemas. Explicit compiler tables link aliases and XML/JSON type names. Historical literal JSON constructors are decoded without filtering keywords. Computed constructors use `form: 'computed'`, `schema: null` and original expression node IDs: null means the complete computation is retained without execution. `mappingRules` links the compiler's original mapping behavior. The selected compiler sources are retained for inspection; this library does not reproduce the entire NIST XSLT execution toolchain.

<!-- @section Completeness evidence @description Defines coverage checks and the handling of historical examples and opaque content. -->
## Completeness evidence

Every production `src/metaschema/*.xml` module is interpreted, including unused definitions. Worked examples under `src/metaschema/examples/` remain retained source documents classified as `upstream-example`; they are not production OSCAL modules. Some historical examples do not conform to their release's grammar, so this distinction prevents them from changing production defaults.

Documentation and example subtrees remain complete mixed XML. They are opaque to definition extraction: an OSCAL-looking element in an example cannot become a real definition or constraint. Namespaced extension content remains in the XML graph; unknown core semantic constructs outside opaque content fail generation.

The coverage ledger classifies every retained node and inventories every element/attribute by expanded name. Typed records separately retain recognized constructs; the ledger does not substitute for semantic extraction. Tests audit all 14 releases, every source digest/span, imports, definition targets, group membership, grammar provenance, entity-sourced enumeration content, historical constraints and mappings. Synthetic tests exercise scope shadowing, local visibility, duplicate definitions, cycles, entity invocation contexts, malformed inputs and ambiguous grammar matches.

All 116 model exports are compiled and executed from independently packed and installed all/major/exact distributions. Matching graph, schema, declaration and model-runtime bytes must be identical across those distributions. Each model export shares its release graph within a package installation; independently installed packages contain independent graph copies.
