// The playground page: reads the form, runs rn-privacy's analysis and shows the reports.
import { run } from './playground.js';
import { RULES } from './lib/rules.js';

const EXAMPLE = {
  name: 'my-app',
  dependencies: {
    expo: '~58.0.0',
    react: '19.2.0',
    'react-native': '0.83.0',
    '@react-native-async-storage/async-storage': '3.1.1',
    '@react-native-firebase/analytics': '^27.2.0',
    '@react-native-firebase/app': '^27.2.0',
    '@react-native-firebase/crashlytics': '^27.2.0',
    '@sentry/react-native': '~8.37.0',
    'expo-camera': '~58.0.4',
    'expo-location': '~58.0.3',
    'react-native-google-mobile-ads': '^17.4.0',
    'react-native-onesignal': '^5.6.0',
    'react-native-purchases': '^12.1.0',
  },
  devDependencies: { typescript: '~5.9.0' },
};

const $ = (id) => document.getElementById(id);
const sdkCount = RULES.filter((r) => r.sources.length).length;
$('sdk-count').textContent = String(sdkCount);

let result = null;
let view = 'markdown';

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Inline Markdown: code, bold, links (http/https only). */
function inline(text) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part) => {
    if (/^`[^`]+`$/.test(part)) return `<code>${escape(part.slice(1, -1))}</code>`;
    return escape(part)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>')
      .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" rel="noopener">$2</a>');
  }).join('');
}

/** The Markdown rn-privacy writes: headings, paragraphs, lists, quotes and tables. */
function markdown(md) {
  const lines = md.split('\n');
  const html = [];
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    const heading = /^(#{1,3}) (.*)$/.exec(line);
    if (heading) { html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`); i++; continue; }
    if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
      const cells = (row) => row.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r, n) => n !== 1 || !/^\|[\s\-|:]+\|$/.test(r));
      const [head, ...rest] = body;
      html.push(`<div class="table"><table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rest.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    if (line.startsWith('> ')) {
      const quote = [];
      while (i < lines.length && lines[i].startsWith('>')) quote.push(lines[i++].replace(/^> ?/, ''));
      html.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
      continue;
    }
    if (/^\s*(- |\d+\. )/.test(line)) {
      const ordered = /^\s*\d+\. /.test(line);
      const items = [];
      while (i < lines.length && /^\s*(- |\d+\. )/.test(lines[i])) items.push(lines[i++].replace(/^\s*(- |\d+\. )/, ''));
      const tag = ordered ? 'ol' : 'ul';
      html.push(`<${tag}>${items.map((it) => `<li>${inline(it)}</li>`).join('')}</${tag}>`);
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3} |\||> |\s*(- |\d+\. ))/.test(lines[i])) para.push(lines[i++]);
    html.push(`<p>${inline(para.join(' '))}</p>`);
  }
  return html.join('\n');
}

function show() {
  if (!result) return;
  $('panel').innerHTML = markdown(result[view]);
  for (const tab of document.querySelectorAll('[role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.view === view));
}

function analyse() {
  const out = run($('pkg').value, $('config').value, { includeConditional: $('conditional').checked });
  $('error').hidden = !out.error;
  if (out.error) {
    $('error').textContent = out.error;
    $('results').hidden = true;
    result = null;
    return;
  }
  result = out;
  const sdks = out.recognised.filter((r) => !r.app).length;
  const own = out.recognised.length - sdks;
  const ownText = own ? `, plus ${own} ${own === 1 ? 'rule' : 'rules'} of your own for the app` : '';
  $('summary').textContent = sdks || own
    ? `${sdks} of your ${out.dependencies} ${out.dependencies === 1 ? 'dependency has a rule' : 'dependencies have rules'}${ownText}:`
    : `None of your ${out.dependencies} dependencies is in the rules database yet.`;
  $('chips').innerHTML = out.recognised.map(({ name, version, rule, app }) => {
    const label = app
      ? `${escape(rule.name)} <small>your app</small>`
      : `${escape(rule.name)} <small>${escape(name)}${version ? `@${escape(version)}` : ''}</small>`;
    const url = [...rule.sources, ...(rule.android?.sources ?? [])][0];
    return `<li>${url ? `<a href="${escape(url)}" rel="noopener" title="Where this rule comes from">${label}</a>` : `<span>${label}</span>`}</li>`;
  }).join('');
  $('unknown-box').hidden = !out.unknown.length;
  $('unknown-summary').textContent = `${out.unknown.length} ${out.unknown.length === 1 ? 'dependency has' : 'dependencies have'} no rule`;
  $('unknown-list').textContent = out.unknown.join(', ');
  $('results').hidden = false;
  show();
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); analyse(); $('results').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
$('example').addEventListener('click', () => { $('pkg').value = JSON.stringify(EXAMPLE, null, 2); analyse(); });
$('conditional').addEventListener('change', () => { if (result) analyse(); });
for (const tab of document.querySelectorAll('[role="tab"]')) {
  tab.addEventListener('click', () => { view = tab.dataset.view; show(); });
  tab.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    const next = tabs[(tabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    next.focus(); next.click();
  });
}

const FILES = { markdown: 'store-privacy.md', appstore: 'app-store-privacy.md', inventory: 'privacy-inventory.md' };
$('copy').addEventListener('click', async () => {
  if (!result) return;
  try {
    await navigator.clipboard.writeText(result[view]);
    $('copy').textContent = 'Copied';
  } catch {
    $('copy').textContent = 'Copy failed';
  }
  setTimeout(() => { $('copy').textContent = 'Copy Markdown'; }, 1500);
});
$('download').addEventListener('click', () => {
  if (!result) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([result[view]], { type: 'text/markdown' }));
  a.download = FILES[view];
  a.click();
  URL.revokeObjectURL(a.href);
});
