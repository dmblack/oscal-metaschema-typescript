<!-- @section Reproducibility @description Records independently runnable acquisition, generation, verification and packaging stages. -->
# Reproducibility and provenance

`sources.lock.json` records the upstream OSCAL repository, each exact release/source commit, original published JSON Schema digests, original notices, every acquired Metaschema module/entity, pinned language resources and selected compiler mapping sources. Each Git resource has its original Git blob identity and a SHA-256 digest. Vendored upstream files have Git text conversion disabled.

`generator.lock.json` pins the reviewed parent generator commit. `package-lock.json` pins its HTTPS codeload artifact by integrity, its transitive compiler dependencies, the XML parser and TypeScript. A fresh checkout needs only the maintained Node/npm toolchain and `npm ci --ignore-scripts` before offline generation. The compiler's normalized JSON Schema input is a clone; the source JSON Schema bytes are retained unchanged.

<!-- @section Stages @description Specifies stage inputs and receipts without implicitly acquiring or publishing resources. -->
## Independent stages

| Stage | Command | Evidence |
| --- | --- | --- |
| Acquire | `npm run sources:acquire -- --output NEW_DIRECTORY` | New complete vendor tree and deterministic source lock; maintained inputs untouched |
| Generate | `npm run build -- --output NEW_DIRECTORY` | Full, major and exact packages; generation receipt hashes every artifact and implementation input |
| Verify consumers | `npm run test:consumer -- --output DIRECTORY` | Offline tarball installation, strict NodeNext compilation and runtime metadata traversal for every model/package |
| Reproduce | `npm run verify:reproducibility` | Separate processes, different working directories/locales/timezones; every output and tarball byte compared |
| Pack | `npm run pack:distributions -- --output DIRECTORY --destination NEW_DIRECTORY` | Tarballs and archive receipt binding original generation, exact bytes and packing toolchain |
| Prepare candidates | `npm run release:prepare -- --output DIRECTORY` | Reviewable release plan, notes, checksum files and provenance; no GitHub publication |

Acquisition fetches original schemas from NIST release assets and module/language/compiler files from exact upstream commits. It validates Git blob identities before writing unchanged bytes. A producer source-lock hash establishes the traceable selection of JSON schemas. If NIST's live stable inventory differs from the reviewed producer snapshot, acquisition fails and requires a deliberate source update.

Generation verifies the complete vendored inputs offline, freezes generator implementation identities before work, and checks those identities again before promoting its owned staging directory. Errors never produce an apparently successful partial output, substitute unknown roots, or omit failed releases. Outputs contain no wall-clock timestamps or machine-specific paths.

The model's `generator` provenance includes the parent repository/commit, implementation-inventory digest, source-lock digest, dependency-lock digest and actual Node runtime. Generation receipts additionally record every implementation/artifact digest. Package manifests record matching source/declaration/graph identities. Original source text and schema sidecars allow independent byte checks from installed packages.

<!-- @section Coverage @description Lists stable release selection and explicit upstream prerelease exclusions. -->
## Reviewed release snapshot

The snapshot includes `v1.0.0`, `v1.0.1`, `v1.0.2`, `v1.0.3`, `v1.0.4`, `v1.0.6`, `v1.1.0`, `v1.1.1`, `v1.1.2`, `v1.1.3`, `v1.2.0`, `v1.2.1`, `v1.2.2` and `v1.2.3`.

NIST marks `v1.0.5` as a prerelease. The lock also explicitly excludes `v1.0.0-rc1`, `v1.0.0-rc2`, `v1.0.0-milestone1`, `v1.0.0-milestone2` and `v1.0.0-milestone3` as prereleases. A stable-looking tag is not sufficient to override the upstream release classification.

Full, major and exact packages use one dated generator candidate identity. GitHub candidate tags use `rollup/2026.12.9-rc.1` and `oscal/v1.2.3/2026.12.9-rc.1`, with an exact candidate for every selected OSCAL release. Future generator corrections change the snapshot identity while preserving exact OSCAL import paths. A graph contract change must also be assessed against `formatVersion` independently of upstream OSCAL coverage.

<!-- @section Maintainer identity @description Preserves explicit contributor attribution and original upstream licensing. -->
## Contribution and notices

Project code is MIT licensed and attributed to dmblack. Vendored original notices retain their upstream terms. New source acquisition, implementation changes and publication remain distinct reviewable actions. GitHub verification builds and retains artifacts; it does not publish releases or npm packages.
