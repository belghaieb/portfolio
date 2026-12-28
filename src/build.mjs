// Bundles src/scenes.js into js/scenes.js.
// Usage: MODULES=<folder with three and rolldown>/node_modules node src/build.mjs
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const modules = resolve(process.env.MODULES ?? 'node_modules');
const { build } = await import(pathToFileURL(createRequire(modules + '/').resolve('rolldown')).href);
await build({ input: 'src/scenes.js', resolve: { modules: [modules] }, output: { file: 'js/scenes.js', format: 'iife', minify: true } });
