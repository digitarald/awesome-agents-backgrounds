import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
const variants = ['dark', 'light', 'light-contrast'];
const handle = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const filename = /^[a-z0-9][a-z0-9.-]*\.webp$/;

export function escape(value) {
  return String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

export function validate(catalog) {
  if (!Array.isArray(catalog.backgrounds) || !catalog.backgrounds.length) {
    throw new Error('The catalog must have at least one background.');
  }
  const ids = new Set();
  const files = new Set();
  if (catalog.backgrounds.filter(entry => entry.featured).length > 1) { throw new Error('Only one wallpaper may be featured.'); }
  for (const entry of catalog.backgrounds) {
    if (!slug.test(entry.id ?? '') || ids.has(entry.id)) { throw new Error(`Invalid or duplicate background ID: ${entry.id}`); }
    ids.add(entry.id);
    for (const field of ['name', 'tagline', 'description']) {
      if (typeof entry[field] !== 'string' || !entry[field].trim()) { throw new Error(`${entry.id}: missing ${field}`); }
    }
    if (!handle.test(entry.author ?? '') || (entry.submittedBy && !handle.test(entry.submittedBy))) { throw new Error(`${entry.id}: invalid GitHub handle`); }
    if (entry.license !== 'CC-BY-4.0') { throw new Error(`${entry.id}: artwork must use CC-BY-4.0`); }
    if (entry.assistedBy && typeof entry.assistedBy !== 'string') { throw new Error(`${entry.id}: assistedBy must be a string`); }
    if (entry.featured !== undefined && typeof entry.featured !== 'boolean') { throw new Error(`${entry.id}: featured must be a boolean`); }
    if (!Array.isArray(entry.variants) || entry.variants.length !== variants.length) { throw new Error(`${entry.id}: provide dark, light, and light-contrast variants`); }
    for (const [index, variant] of entry.variants.entries()) {
      if (variant.id !== variants[index]) { throw new Error(`${entry.id}: variants must be dark, light, light-contrast in that order`); }
      if (!variant.label || !variant.alt) { throw new Error(`${entry.id}: ${variant.id} needs a label and alt text`); }
      if (variant.stillFrame !== undefined && (!Number.isInteger(variant.stillFrame) || variant.stillFrame < 0)) { throw new Error(`${entry.id}: stillFrame must be a non-negative integer`); }
      for (const field of ['file', 'preview', 'still']) {
        if (!filename.test(variant[field] ?? '') || variant[field].includes('..') || files.has(variant[field])) {
          throw new Error(`${entry.id}: invalid or duplicate ${field}: ${variant[field]}`);
        }
        files.add(variant[field]);
      }
    }
  }
  return catalog;
}

export function card(entry, active = Boolean(entry.featured)) {
  const dark = entry.variants[0];
  const author = `<a href="https://github.com/${escape(entry.author)}">@${escape(entry.author)}</a>`;
  const submitted = entry.submittedBy && entry.submittedBy.toLowerCase() !== entry.author.toLowerCase() ? ` · submitted by <a href="https://github.com/${escape(entry.submittedBy)}">@${escape(entry.submittedBy)}</a>` : '';
  const assisted = entry.assistedBy ? ` · with ${escape(entry.assistedBy)}` : '';
  const data = JSON.stringify(Object.fromEntries(entry.variants.map(({ id, file, preview, still, alt }) => [id, { file, preview, still, alt }]))).replace(/</g, '\\u003c');
  const download = (variant, field) => `<a href="assets/${escape(variant[field])}" download aria-label="Download ${escape(entry.name)} ${escape(variant.label)} ${field === 'still' ? 'still' : 'animated'} wallpaper">${escape(variant.label)}</a>`;
  return `<article class="wallpaper" id="art-${escape(entry.id)}" data-wallpaper="${escape(entry.id)}" data-variant="dark" data-active="${active ? 'true' : 'false'}" aria-labelledby="${escape(entry.id)}-title">
  <script type="application/json">${data}</script>
  <div class="stage-top"><h2 id="${escape(entry.id)}-title">${escape(entry.name)}</h2><span class="preview-label" aria-label="Current preview theme">Dark</span></div>
  <div class="preview">
    <img src="assets/${escape(dark.preview)}" alt="${escape(dark.alt)}" width="960" height="540" decoding="async" ${active ? 'fetchpriority="high"' : 'loading="lazy"'}>
    <div class="chat-simulation" role="img" aria-label="Mock Agents chat initial screen over the wallpaper, for scale; not interactive.">
      <div class="chat-mock" aria-hidden="true">
        <div class="mock-greeting">What’s the move?</div>
        <div class="mock-context">
          <span><svg class="mock-icon"><use href="#mock-computer"/></svg>This Computer</span>
          <span><svg class="mock-icon"><use href="#mock-folder"/></svg>workspace</span>
          <span><svg class="mock-icon"><use href="#mock-branch"/></svg>main</span>
          <span class="mock-context-extra"><svg class="mock-icon"><use href="#mock-sync"/></svg>2</span>
          <span class="mock-context-extra"><svg class="mock-icon"><use href="#mock-agent"/></svg>Copilot</span>
          <svg class="mock-icon mock-context-chevron"><use href="#mock-chevron"/></svg>
        </div>
        <div class="mock-composer">
          <div class="mock-placeholder">Pitch your idea</div>
          <div class="mock-toolbar">
            <div class="mock-toolbar-side">
              <svg class="mock-icon"><use href="#mock-plus"/></svg>
              <span><svg class="mock-icon"><use href="#mock-chat"/></svg>Interactive</span>
              <span class="mock-permission">Allow all</span>
            </div>
            <div class="mock-toolbar-side mock-toolbar-right">
              <span class="mock-model"><svg class="mock-icon"><use href="#mock-agent"/></svg>Copilot Fusion</span>
              <span class="mock-quality">High</span>
              <svg class="mock-icon"><use href="#mock-tools"/></svg>
              <svg class="mock-icon"><use href="#mock-mic"/></svg>
              <svg class="mock-icon mock-wave"><use href="#mock-wave"/></svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div class="wallpaper-body">
    <div class="wallpaper-copy"><p class="credit">by ${author}${submitted}${assisted}</p><p class="description">${escape(entry.description)}</p></div>
    <div class="wallpaper-actions"><a class="download" href="assets/${escape(dark.file)}" download aria-label="Download ${escape(entry.name)} (current theme)"><span>Download</span><span aria-hidden="true">↘</span></a><details class="more-downloads"><summary>All versions</summary><div><div class="downloads"><span>Animated:</span>${entry.variants.map(variant => download(variant, 'file')).join(' ')}</div><div class="downloads"><span>Still:</span>${entry.variants.map(variant => download(variant, 'still')).join(' ')}</div></div></details></div>
  </div>
</article>`;
}

export async function build() {
  const catalog = validate(JSON.parse(await readFile(path.join(root, 'catalog.json'), 'utf8')));
  const template = await readFile(path.join(root, 'site/index.html'), 'utf8');
  const entries = [...catalog.backgrounds].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  const featured = entries.find(entry => entry.featured) ?? entries[0];
  const gallery = entries.map(entry => card(entry, entry === featured)).join('\n');
  const index = entries.map((entry, index) => `<a href="#art-${escape(entry.id)}" data-select="${escape(entry.id)}"${entry === featured ? ' aria-current="true"' : ''}><span class="index-number">${String(index + 1).padStart(2, '0')}</span><span>${escape(entry.name)}</span><span class="index-arrow" aria-hidden="true">↗</span></a>`).join('\n');
  if (!template.includes('{{gallery}}') || !template.includes('{{index}}')) { throw new Error('The site template is missing its gallery or index marker.'); }
  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(path.join(output, 'index.html'), template.replace('{{gallery}}', gallery).replace('{{index}}', index)),
    cp(path.join(root, 'site/styles.css'), path.join(output, 'styles.css')),
    cp(path.join(root, 'site/gallery.js'), path.join(output, 'gallery.js')),
    cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true }),
  ]);
  for (const entry of catalog.backgrounds) {
    for (const variant of entry.variants) {
      for (const field of ['file', 'preview', 'still']) {
        await readFile(path.join(output, 'assets', variant[field]));
      }
    }
  }
  return output;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  build().then(folder => console.log(`Built gallery in ${path.relative(root, folder)}/`)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
