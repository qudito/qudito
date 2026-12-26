// Node-only entry point for @qudito/core. Keep BROWSER/edge-only code out of here,
// and keep Node-only code (the jiti-based config loader) out of the main barrel
// (./index.ts) so the engine stays browser-bundleable. Import via '@qudito/core/node'.
export { loadConfig } from './config/load'
export { generateMarkdocTagsInclude } from './blocks/generate-markdoc'
