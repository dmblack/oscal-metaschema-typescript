<!-- @section Project purpose @description Defines the enriched library contract and its authoritative inputs. -->
# oscal-metaschema-typescript

Complete typed OSCAL Metaschema metadata, alongside exact-version OSCAL document types. The generator covers all **14 stable published OSCAL releases** in the pinned source snapshot, from `v1.0.0` through `v1.2.3`: **116 model exports** across **16 distributions**.

Each model exports its `Document` type and a runtime `metadata` value. Models in the same OSCAL release share one complete release graph. Loading the package root loads only navigation helpers; it does not load every graph.

| Information | Representation |
| --- | --- |
| Definitions and imports | All production modules, global/local/inline and unused definitions, ordered import bindings, resolved occurrences |
| Grouping and choices | Ordered nested model groups, choices, wildcard declarations and occurrence bounds |
| Datatypes and defaults | Exact grammar datatype names, XML type/facet catalogs, JSON schemas, compiler mapping tables and historical aliases |
| XML/JSON mappings | Root/use names, grouping behavior, JSON keys/value keys, flag references and applicable attribute facts |
| Documentation and annotations | Complete mixed XML, formal names, descriptions, remarks, examples, namespace-aware properties and every original attribute |
| Constraints and references | All constraint forms, complete members/enumerations/key fields/messages, namespace contexts, expressions, index-name candidates and structural references |
| Provenance | Original UTF-8 text, SHA-256, upstream commit/path/URL, exact syntax spans and entity inclusion ancestry |

Constraints and computed compiler mappings are preserved for downstream interpreters. This library does not evaluate Metapath/XPath, execute XSLT, convert OSCAL instances, or establish full OSCAL validation. TypeScript assignability is also not OSCAL validation.

<!-- @section Consumer use @description Demonstrates matching runtime metadata and document types from an installed tarball. -->
## Use the generated library

Build the tarballs below, then install the desired distribution:

```sh
# Install a generated exact-version package without a registry dependency.
npm install /absolute/path/to/dist/archives/oscal-metaschema-typescript-v1.2.3-2026.12.9-rc.1.tgz
```

```ts
/** Document typing and metadata refer to the same exact upstream model. */
import type { Document } from 'oscal-metaschema-typescript-v1.2.3/v1.2.3/catalog';
import { metadata } from 'oscal-metaschema-typescript-v1.2.3/v1.2.3/catalog';
import { getDefinition, getXmlNode, getSourceText, locateSource } from 'oscal-metaschema-typescript-v1.2.3';

/** Inspect a root definition and its original NIST syntax and location. */
const root = getDefinition(metadata.graph, metadata.rootDefinitionIds[0]);
const node = getXmlNode(metadata.graph, root.nodeId);
console.log(root.name, getSourceText(metadata.graph, node.source));
console.log(locateSource(metadata.graph, node.source));

/** Complete typed constraint metadata is available to a downstream validator. */
const constraints = metadata.graph.constraints.filter((constraint) => root.constraintIds.includes(constraint.id));
console.log(constraints.map((constraint) => [constraint.kind, constraint.expressions]));
```

The `complete` model is a union of its declared imported roots. Every model view supplies `rootModuleId`, its complete `moduleIds` closure and its `rootDefinitionIds`. The graph itself retains the whole release, including definitions outside that view. Filter by module IDs when inspecting only a model's source context.

Use `getXmlNode` to follow ordered documentation or constraint children; `entity-reference` nodes retain their expansion children. `getSourceText` returns original syntax, while parsed attribute values are XML-normalized. Span offsets count UTF-16 code units; `locateSource` provides original UTF-8 byte offsets and one-based line/column coordinates.

Original JSON Schema assets are available at model subpaths ending in `.schema.json`. A release's shared graph is available at `v1.2.3/metaschema`. The public metadata types and helpers are also exported from `metadata`.

<!-- @section Distribution identity @description Separates package snapshots, upstream OSCAL coverage and public metadata format versions. -->
## Distribution and version identities

| Package | OSCAL coverage |
| --- | --- |
| `oscal-metaschema-typescript` | Every stable release in the pinned snapshot |
| `oscal-metaschema-typescript-v1` | Every selected OSCAL 1.x release |
| `oscal-metaschema-typescript-v1.2.3` | Exactly OSCAL 1.2.3; one package exists for each selected release |

All packages use the independent dated candidate version **`2026.12.9-rc.1`**. The package name and exact import path identify OSCAL coverage; the package version identifies the generator snapshot. A same-day candidate revision increments `rc.N`. The graph's `formatVersion: '1'` identifies the metadata contract independently of either version.

The snapshot includes stable releases available in the reviewed NIST inventory; generation never consults today's date or silently adds versions. The excluded NIST prereleases, including `v1.0.5`, remain recorded in `sources.lock.json`.

Packages remain private to registry publishing and are distributed as reproducible tarballs. GitHub release tooling prepares a dated `rollup/<snapshot>` candidate and `oscal/<exact-tag>/<snapshot>` candidates, with checksums and provenance. Publication is separate from building or preparing assets.

<!-- @section Reproduction @description Documents independent offline generation and consumer verification after dependency installation. -->
## Reproduce and verify

From a generator repository checkout, use the exact Node version in `.node-version` (**24.14.0**, bundled npm **11.9.0**).

```sh
# Install only the pinned dependency graph; do not run dependency lifecycle scripts.
npm ci --ignore-scripts

# Audit the parser, all historical releases, grammar defaults and structural failure cases.
npm test
npm run test:generator-api

# Generate every package into a new dist directory from the vendored source lock, offline.
npm run build

# Pack and install every distribution locally; compile and execute every model export.
npm run test:consumer

# Rebuild in separate processes and compare every generated and packed byte.
npm run verify:reproducibility

# Create distributable archives and reviewable GitHub candidate manifests.
npm run pack:distributions
npm run release:prepare
```

Builds refuse to replace an existing output directory. Use `npm run build -- --output NEW_DIRECTORY` for another build. Verification uses temporary directories and removes only directories it creates; set `TMPDIR` to a filesystem with adequate space if necessary. The full output includes original source text and schemas, so it is intentionally larger than a declaration-only library.

Source acquisition is a separate network operation:

```sh
# Acquire an independent source pack without replacing maintained inputs.
npm run sources:acquire -- --output .tmp/new-source-pack
```

An optional `GITHUB_TOKEN` authenticates GitHub inventory requests. Acquisition verifies Git blob identities and SHA-256 digests, pins the release's language grammar independently of its compiler, and requires live stable-release coverage to agree with the reviewed parent snapshot. Review a new pack before adopting it.

See [architecture and completeness](docs/architecture.md), [reproducibility and provenance](docs/reproducibility.md), and [contributor requirements](AGENTS.md).

<!-- @section Source and license @description Attributes the traceable parent generator and distinguishes original upstream terms. -->
## Source and licensing

The document generator and reusable distribution infrastructure come from the MIT-licensed [dmblack/oscal-typescript](https://github.com/dmblack/oscal-typescript), pinned by commit and dependency integrity. Original NIST schemas and Metaschema sources remain authoritative; OSCAL Ops output is not consumed as input. Its enrichment workflow was reviewed to understand the intended consumer use.

Project code is MIT licensed. Original OSCAL, Metaschema and compiler notices are retained unchanged in the checkout and generated packages. Contributor identity is **dmblack**.
