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
  for (const entry of catalog.backgrounds) {
    if (!slug.test(entry.id ?? '') || ids.has(entry.id)) { throw new Error(`Invalid or duplicate background ID: ${entry.id}`); }
    ids.add(entry.id);
    for (const field of ['name', 'tagline', 'description']) {
      if (typeof entry[field] !== 'string' || !entry[field].trim()) { throw new Error(`${entry.id}: missing ${field}`); }
    }
    if (!handle.test(entry.author ?? '') || (entry.submittedBy && !handle.test(entry.submittedBy))) { throw new Error(`${entry.id}: invalid GitHub handle`); }
    if (entry.license !== 'CC-BY-4.0') { throw new Error(`${entry.id}: artwork must use CC-BY-4.0`); }
    if (entry.assistedBy && typeof entry.assistedBy !== 'string') { throw new Error(`${entry.id}: assistedBy must be a string`); }
    if (!Array.isArray(entry.variants) || entry.variants.length !== variants.length) { throw new Error(`${entry.id}: provide dark, light, and light-contrast variants`); }
    for (const [index, variant] of entry.variants.entries()) {
      if (variant.id !== variants[index]) { throw new Error(`${entry.id}: variants must be dark, light, light-contrast in that order`); }
      if (!variant.label || !variant.alt) { throw new Error(`${entry.id}: ${variant.id} needs a label and alt text`); }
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

export function card(entry) {
  const dark = entry.variants[0];
  const author = `<a href="https://github.com/${escape(entry.author)}">@${escape(entry.author)}</a>`;
  const submitted = entry.submittedBy && entry.submittedBy.toLowerCase() !== entry.author.toLowerCase() ? ` · submitted by <a href="https://github.com/${escape(entry.submittedBy)}">@${escape(entry.submittedBy)}</a>` : '';
  const assisted = entry.assistedBy ? ` · with ${escape(entry.assistedBy)}` : '';
  const data = JSON.stringify(Object.fromEntries(entry.variants.map(({ id, file, preview, alt }) => [id, { file, preview, alt }]))).replace(/</g, '\\u003c');
  const download = (variant, field) => `<a href="assets/${escape(variant[field])}" download aria-label="Download ${escape(entry.name)} ${escape(variant.label)} ${field === 'still' ? 'still' : 'animated'} wallpaper">${escape(variant.label)}</a>`;
  return `<article class="wallpaper" data-wallpaper="${escape(entry.id)}" data-variant="dark" aria-labelledby="${escape(entry.id)}-title">
  <script type="application/json">${data}</script>
  <div class="preview">
    <img src="assets/${escape(dark.preview)}" alt="${escape(dark.alt)}" width="960" height="540" decoding="async" loading="lazy">
    <button type="button" class="play" aria-pressed="false" aria-label="Play or pause ${escape(entry.name)} preview" hidden><span class="play-symbol" aria-hidden="true"><svg viewBox="0 0 12 12" width="11" height="11"><path d="M3 2l6 4-6 4z"/></svg></span><span class="play-label">Play preview</span></button>
  </div>
  <div class="wallpaper-body">
    <div class="title-row"><h3 id="${escape(entry.id)}-title">${escape(entry.name)}</h3><span class="preview-label" aria-label="Current preview theme">Dark</span></div>
    <p class="tagline">${escape(entry.tagline)}</p>
    <p class="description">${escape(entry.description)}</p>
    <p class="credit">by ${author}${submitted}${assisted}</p>
    <div class="downloads"><span>Animated:</span>${entry.variants.map(variant => download(variant, 'file')).join(' ')}</div>
    <details class="still-downloads"><summary>Prefer a still?</summary><div>${entry.variants.map(variant => download(variant, 'still')).join(' ')}</div></details>
  </div>
</article>`;
}

export async function build() {
  const catalog = validate(JSON.parse(await readFile(path.join(root, 'catalog.json'), 'utf8')));
  const template = await readFile(path.join(root, 'site/index.html'), 'utf8');
  const gallery = catalog.backgrounds.map(card).join('\n');
  if (!template.includes('{{gallery}}')) { throw new Error('The site template is missing its gallery marker.'); }
  await mkdir(output, { recursive: true });
  await Promise.all([
    writeFile(path.join(output, 'index.html'), template.replace('{{gallery}}', gallery)),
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
