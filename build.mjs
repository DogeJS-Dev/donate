import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';

const common = { logLevel: 'error', bundle: true, target: 'es2022', legalComments: 'none', minify: true };

// Browser <script src>: one self-contained IIFE per page (never .mjs on the site).
for (const [entry, out] of [
  ['src/page-d.ts', 'dist/d.js'],
  ['src/page-overlay.ts', 'dist/overlay.js'],
  ['src/page-maker.ts', 'dist/maker.js'],
]) {
  await build({ ...common, entryPoints: [entry], format: 'iife', outfile: out });
}
// Helpers only (no DOM at module top level), for tests, Node and other tools.
await build({ ...common, entryPoints: ['src/index.ts'], format: 'esm', outfile: 'dist/index.mjs' });
execFileSync('npx', ['tsc', '-p', 'tsconfig.build.json'], { stdio: 'inherit' });
