#!/usr/bin/env node
// Builds the browser playground into site/: the files in playground/, plus the rn-privacy modules
// it imports, compiled as ES modules (browsers cannot load dist/, which is CommonJS) into site/lib/.
//
//   node scripts/build-playground.mjs [outDir]
//
// The browser loads the modules as they are. index.html maps node:fs and node:path to the small
// stand-ins in playground/shims, since nothing in the playground reads files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import os from 'node:os';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'playground');
const OUT = path.resolve(process.argv[2] ?? path.join(ROOT, 'site'));

// Compile src/ as ES modules into a temporary folder.
const DIST = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-privacy-esm-'));
execFileSync(process.execPath, [
  path.join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc'), '-p', path.join(ROOT, 'tsconfig.json'),
  '--module', 'ES2022', '--moduleResolution', 'Bundler', '--declaration', 'false', '--outDir', DIST,
], { stdio: 'inherit' });

/** Relative imports of an ES module ("./x.js"). */
function relativeImports(code) {
  return [...code.matchAll(/(?:^|\n)\s*(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]/g)].map((m) => m[1]);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(SRC, OUT, { recursive: true });

// Follow imports from the playground into dist/, copying each module once.
const pending = relativeImports(fs.readFileSync(path.join(SRC, 'playground.js'), 'utf8'))
  .filter((p) => p.startsWith('./lib/'))
  .map((p) => p.slice('./lib/'.length));
const copied = new Set();
while (pending.length) {
  const file = pending.pop();
  if (copied.has(file)) continue;
  const from = path.join(DIST, file);
  if (!fs.existsSync(from)) throw new Error(`${file} is imported but was not compiled.`);
  const code = fs.readFileSync(from, 'utf8').replace(/\n\/\/# sourceMappingURL=.*$/, '');
  fs.mkdirSync(path.dirname(path.join(OUT, 'lib', file)), { recursive: true });
  fs.writeFileSync(path.join(OUT, 'lib', file), code);
  copied.add(file);
  for (const dep of relativeImports(code)) pending.push(path.posix.normalize(path.posix.join(path.posix.dirname(file), dep)));
}

fs.rmSync(DIST, { recursive: true, force: true });
// Lets Node load the built files too (the tests do), whatever the root package.json says.
fs.writeFileSync(path.join(OUT, 'package.json'), '{ "type": "module" }\n');

const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const index = path.join(OUT, 'index.html');
fs.writeFileSync(index, fs.readFileSync(index, 'utf8').replaceAll('__VERSION__', version));
console.log(`Built the playground in ${path.relative(process.cwd(), OUT) || '.'} (${copied.size} modules, rn-privacy ${version}).`);
