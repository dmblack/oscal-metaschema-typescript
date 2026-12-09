<!-- @section Contributor contract @description Defines complete, source-linked OSCAL Metaschema generation and reproducibility requirements. -->
# Contributor instructions

- Cover every stable published OSCAL release and record excluded draft/prerelease releases. Preserve every exact version in dated complete, per-major and exact-release distributions.
- Use pinned NIST OSCAL JSON Schemas, original Metaschema modules, complete import/entity closures, and their associated pinned Metaschema language/datatype resources. Never treat OSCAL Ops rendering descriptors as complete or authoritative inputs.
- Reuse the exactly pinned oscal-typescript generator or its traceable artifacts, preserving the complete upstream and intermediary provenance chain.
- Preserve original upstream bytes and notices. Parsing, entity expansion and normalization operate on independent compiler input; resolve only explicitly locked resources, never ambient network or filesystem locations.
- Preserve all source constructs, ordered documentation markup, namespaced annotations, choices, cardinalities, mappings, declared defaults, constraint bodies and source locations. Unsupported semantic constructs and unresolved/ambiguous references must fail explicitly.
- Emit usable TypeScript document declarations and complete typed metadata. Preserving constraints and compiling TypeScript do not execute Metapath expressions or establish runtime OSCAL validation.
- Keep source acquisition, generation, packaging, consumer verification and reproducibility independently runnable. Fail on errors; never substitute unknown roots or silently omit a release.
- All developed functions and code sections require JSDoc comments describing form and function. Clarify unresolved contract questions before dependent implementation.
- Project code is MIT licensed. Vendored upstream resources retain original notices and terms. Contributor identity is dmblack.
