// Copies the built page scripts into the website (always .js, never .mjs: the CDN serves .mjs with the wrong type)
// and rewrites the maker's markup from the string table. Usage: node scripts/site.mjs [SITE_DIR] [STAMP]
import { copyFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkg = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = process.argv[2] ?? '../website/site';
const stamp = process.argv[3] ?? '202612011200';
for (const [from, to] of [
  ['dist/d.js', 'd/d.js'],
  ['dist/overlay.js', 'd/overlay/overlay.js'],
  ['dist/maker.js', 'donate/app/maker.js'],
]) {
  if (!existsSync(join(pkg, from))) throw new Error(`build first: ${from} is missing`);
  copyFileSync(join(pkg, from), join(site, to));
  console.log('copied', to);
}
execFileSync('python3', [join(pkg, 'scripts/maker-html.py'), site, stamp], { cwd: pkg, stdio: 'inherit' });
