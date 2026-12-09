/** @file Exposes independently reusable source-to-types and source-to-metadata generators. */
export { generateDeclaration, normalizeSchemaForTypeGeneration, schemaFileToTypeName } from 'oscal-typescript-generator'
export { generateMetaschema, createModelMetadata } from './metadata.mjs'
export { parseXmlSources } from './xml.mjs'
export { getSourceFile, getXmlNode, getDefinition, getSourceText, locateSource } from './runtime.mjs'
export { loadSources, sha256, canonicalJson } from './sources.mjs'
