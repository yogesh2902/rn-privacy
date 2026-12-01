// rn-privacy in the browser: what a project's libraries collect, from its package.json alone.
//
// It uses the same rules and report code as the CLI (copied into ./lib by scripts/build-playground.mjs).
// Without node_modules it cannot scan native code, so required reason APIs and Info.plist purpose
// strings are left to `npx rn-privacy check`.
import { analyze } from './lib/analyze.js';
import { findRule } from './lib/rules.js';
import { formatMarkdown } from './lib/report.js';
import { formatAppStore } from './lib/appstore.js';
import { formatInventory } from './lib/inventory.js';
import { parseConfig, ConfigError } from './lib/config.js';

/** The version a range most likely installs: the first x.y.z in it. Undefined for tags, URLs and workspaces. */
export function versionOf(range) {
  const text = String(range ?? '').replace(/^npm:(@?[^@]+)@/, '');
  if (/^(workspace|file|link|git|github|https?):/.test(text) || text.includes('/')) return undefined;
  return /\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/.exec(text)?.[0];
}

/** Dependencies from a package.json, or from a plain list ("name" or "name@1.2.3", one per line). */
export function readDependencies(text) {
  const trimmed = String(text ?? '').trim();
  if (!trimmed) return { error: 'Paste your package.json first.' };
  if (trimmed.startsWith('{')) {
    let pkg;
    try {
      pkg = JSON.parse(trimmed);
    } catch (err) {
      return { error: `This is not valid JSON: ${err.message}` };
    }
    const deps = pkg && typeof pkg.dependencies === 'object' && pkg.dependencies ? pkg.dependencies : {};
    if (!Object.keys(deps).length) return { error: 'This package.json has no "dependencies". Paste your app\'s package.json, not a library\'s.' };
    return { deps, expo: 'expo' in deps };
  }
  const deps = {};
  for (const line of trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
    const m = /^(@?[^@\s]+)(?:@(\S+))?$/.exec(line);
    if (!m) return { error: `"${line}" is not a package name. Paste a package.json, or one package per line.` };
    deps[m[1]] = m[2] ?? '*';
  }
  return { deps, expo: 'expo' in deps };
}

function report(name, version, rule) {
  return {
    name, version, hasIosNative: false, shipsManifest: [], hasBinaryFramework: false, apis: new Map(), manifestCollected: [],
    rule, manifestIssues: [], declaresTracking: false, trackingDomains: [], androidPermissions: [], unscannedBinaries: [], purposeUses: new Map(),
  };
}

// Sections that need the installed native code: the CLI fills them, the playground cannot.
const NATIVE_ONLY = ['Apple privacy manifest: required reason APIs', 'Library privacy manifests', 'Info.plist purpose strings'];

function withoutNativeSections(markdown) {
  return markdown
    .split(/\n(?=## )/)
    .filter((section) => !NATIVE_ONLY.some((title) => section.startsWith(`## ${title}`)))
    .join('\n');
}

/**
 * Everything the page shows, from the pasted package.json (and rn-privacy.config.json, if any).
 * Returns { error } when the input cannot be read.
 */
export function run(packageText, configText = '', { includeConditional = false } = {}) {
  const input = readDependencies(packageText);
  if (input.error) return input;

  let custom = [];
  if (String(configText).trim()) {
    try {
      custom = parseConfig(JSON.parse(configText), 'rn-privacy.config.json');
    } catch (err) {
      if (err instanceof ConfigError) return { error: `rn-privacy.config.json has problems:\n${err.problems.map((p) => `- ${p}`).join('\n')}` };
      return { error: `rn-privacy.config.json is not valid JSON: ${err.message}` };
    }
  }

  const packages = [];
  const recognised = [];
  const unknown = [];
  for (const [name, range] of Object.entries(input.deps).sort(([a], [b]) => a.localeCompare(b))) {
    const version = versionOf(range);
    const rule = findRule(name, version, custom) ?? findRule(name, version);
    packages.push(report(name, version ?? String(range), rule));
    if (rule) recognised.push({ name, version, rule });
    else unknown.push(name);
  }
  // Rules without packages describe the app itself (its own sign-in, analytics...).
  for (const rule of custom.filter((r) => !r.packages.length)) {
    packages.push(report(rule.name, '-', rule));
    recognised.push({ name: rule.name, rule, app: true });
  }

  const scan = {
    projectDir: '.', projectType: input.expo ? 'expo-managed' : 'bare', packages, missingPackages: [], yarnPnp: false,
    configFile: custom.length ? 'rn-privacy.config.json' : undefined, unusedRules: [], swiftPackagesNotDownloaded: [], extensions: [],
    android: { declared: [], removed: [], merged: null, mergedFile: null },
  };
  const analysis = analyze(scan);
  return {
    dependencies: Object.keys(input.deps).length,
    recognised,
    unknown,
    analysis,
    markdown: withoutNativeSections(formatMarkdown(scan, analysis)),
    appstore: formatAppStore(scan, analysis, includeConditional).replace('run with `--include-conditional`', 'tick "Include data collected only in some setups"'),
    inventory: formatInventory(scan, analysis),
  };
}
