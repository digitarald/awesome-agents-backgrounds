import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'dist');
const variants = ['dark', 'light', 'light-contrast'];
const handle = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const filename = /^[a-z0-9][a-z0-9.-]*\.webp$/;
const site = {
  url: 'https://digitarald.github.io/awesome-agents-backgrounds/',
  title: 'Awesome Agents Backgrounds',
  description: 'A little atmosphere for the VS Code Agents window. Animated ASCII wallpapers for your agents.',
  image: 'assets/social/landing.png',
  imageAlt: 'A gallery of animated ASCII backgrounds for the VS Code Agents window.'
};

function socialImage(id) { return `assets/social/${id}.png`; }
function wallpaperDescription(entry) { return `${entry.tagline} ${entry.description}`; }
function wallpaperImageAlt(entry) { return `${entry.name}: ${entry.variants[0].alt}`; }
function wallpaperUrl(id) { return `${site.url}wallpapers/${id}/`; }

function metadata(entry, landingImageAlt) {
  const title = entry ? `${entry.name} | ${site.title}` : site.title;
  const description = entry ? wallpaperDescription(entry) : site.description;
  const url = entry ? wallpaperUrl(entry.id) : site.url;
  const image = `${site.url}${entry ? socialImage(entry.id) : site.image}`;
  const alt = entry ? wallpaperImageAlt(entry) : landingImageAlt;
  return [
    `<title>${escape(title)}</title>`,
    `<meta name="description" content="${escape(description)}">`,
    `<link rel="canonical" href="${escape(url)}">`,
    `<meta property="og:site_name" content="${escape(site.title)}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:locale" content="en_US">`,
    ...Object.entries({ title, description, url, image, 'image:type': 'image/png', 'image:width': '1200', 'image:height': '630', 'image:alt': alt }).map(([key, value]) => `<meta property="og:${key}" content="${escape(value)}">`),
    `<meta name="twitter:card" content="summary_large_image">`,
    ...Object.entries({ title, description, image, 'image:alt': alt, url }).map(([key, value]) => `<meta name="twitter:${key}" content="${escape(value)}">`),
  ].join('\n  ');
}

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
      for (const field of ['stillFrame', 'socialFrame']) {
        if (variant[field] !== undefined && (!Number.isInteger(variant[field]) || variant[field] < 0)) { throw new Error(`${entry.id}: ${field} must be a non-negative integer`); }
      }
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

export function card(entry, active = Boolean(entry.featured), assetPrefix = '', home = './') {
  const dark = entry.variants[0];
  const author = `<a href="https://github.com/${escape(entry.author)}">@${escape(entry.author)}</a>`;
  const submitted = entry.submittedBy && entry.submittedBy.toLowerCase() !== entry.author.toLowerCase() ? ` · submitted by <a href="https://github.com/${escape(entry.submittedBy)}">@${escape(entry.submittedBy)}</a>` : '';
  const assisted = entry.assistedBy ? ` · with ${escape(entry.assistedBy)}` : '';
  const data = JSON.stringify(Object.fromEntries(entry.variants.map(({ id, file, preview, still, alt }) => [id, { file, preview, still, alt }]))).replace(/</g, '\\u003c');
  const download = (variant, field) => `<a href="${assetPrefix}assets/${escape(variant[field])}" download aria-label="Download ${escape(entry.name)} ${escape(variant.label)} ${field === 'still' ? 'still' : 'animated'} wallpaper">${escape(variant.label)}</a>`;
  return `<article class="wallpaper" id="art-${escape(entry.id)}" data-wallpaper="${escape(entry.id)}" data-variant="dark" data-active="${active ? 'true' : 'false'}" data-social-description="${escape(wallpaperDescription(entry))}" data-social-image="${escape(`${site.url}${socialImage(entry.id)}`)}" data-social-alt="${escape(wallpaperImageAlt(entry))}" aria-labelledby="${escape(entry.id)}-title">
  <script type="application/json">${data}</script>
  <div class="stage-top"><h2 id="${escape(entry.id)}-title">${escape(entry.name)}</h2><span class="preview-label" aria-label="Current preview theme">Dark</span></div>
  <div class="preview">
    <img src="${assetPrefix}assets/${escape(dark.preview)}" alt="${escape(dark.alt)}" width="960" height="540" decoding="async" ${active ? 'fetchpriority="high"' : 'loading="lazy"'}>
    <div class="chat-simulation" role="img" aria-label="Mock Agents chat initial screen over the wallpaper, for scale; not interactive.">
      <div class="chat-mock" aria-hidden="true">
        <div class="mock-greeting">What’s the move?</div>
        <div class="mock-context">
          <span><i class="mock-icon codicon codicon-device-desktop" aria-hidden="true"></i>This Computer</span>
          <span><i class="mock-icon codicon codicon-folder-compact" aria-hidden="true"></i>workspace</span>
          <span><i class="mock-icon codicon codicon-git-branch" aria-hidden="true"></i>main</span>
          <span class="mock-context-extra"><i class="mock-icon codicon codicon-sync" aria-hidden="true"></i>2</span>
          <span class="mock-context-extra"><i class="mock-icon codicon codicon-copilot" aria-hidden="true"></i>Copilot</span>
          <i class="mock-icon codicon codicon-chevron-left mock-context-chevron" aria-hidden="true"></i>
        </div>
        <div class="mock-composer">
          <div class="mock-placeholder">Pitch your idea</div>
          <div class="mock-toolbar">
            <div class="mock-toolbar-side">
              <i class="mock-icon codicon codicon-add-compact" aria-hidden="true"></i>
              <span><i class="mock-icon codicon codicon-comment" aria-hidden="true"></i>Interactive</span>
              <span class="mock-permission">Allow all</span>
            </div>
            <div class="mock-toolbar-side mock-toolbar-right">
              <span class="mock-model"><i class="mock-icon codicon codicon-copilot-compact" aria-hidden="true"></i>Copilot Fusion</span>
              <span class="mock-quality">High</span>
              <i class="mock-icon codicon codicon-settings-compact" aria-hidden="true"></i>
              <i class="mock-icon codicon codicon-mic-compact" aria-hidden="true"></i>
              <i class="mock-icon codicon codicon-voice-mode-compact mock-wave" aria-hidden="true"></i>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
  <div class="wallpaper-body">
    <div class="wallpaper-copy"><p class="credit">by ${author}${submitted}${assisted}</p><p class="description">${escape(entry.description)}</p></div>
    <div class="wallpaper-actions"><a class="download" href="${assetPrefix}assets/${escape(dark.file)}" download aria-label="Download ${escape(entry.name)} (current theme)"><span>Download</span><span aria-hidden="true">↘</span></a><a class="share-link" data-share="${escape(entry.id)}" href="${home}wallpapers/${escape(entry.id)}/" title="Copy the link to ${escape(entry.name)}" aria-label="Share ${escape(entry.name)}">Share</a><details class="more-downloads"><summary>All versions</summary><div><div class="downloads"><span>Animated:</span>${entry.variants.map(variant => download(variant, 'file')).join(' ')}</div><div class="downloads"><span>Still:</span>${entry.variants.map(variant => download(variant, 'still')).join(' ')}</div></div></details></div>
  </div>
</article>`;
}

export async function build() {
  const catalog = validate(JSON.parse(await readFile(path.join(root, 'catalog.json'), 'utf8')));
  const template = await readFile(path.join(root, 'site/index.html'), 'utf8');
  const entries = [...catalog.backgrounds].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  const featured = entries.find(entry => entry.featured) ?? entries[0];
  const shown = [featured, ...entries.filter(entry => entry !== featured)].slice(0, 3).map(entry => entry.name).join(', ');
  const landingImageAlt = `${site.imageAlt} Featuring ${shown}.`;
  const siteData = `data-site-title="${escape(site.title)}" data-site-description="${escape(site.description)}" data-site-image="${escape(`${site.url}${site.image}`)}" data-site-image-alt="${escape(landingImageAlt)}" data-site-url="${escape(site.url)}" data-featured="${escape(featured.id)}"`;
  const render = entry => {
    const assetPrefix = entry ? '../../' : '';
    const home = entry ? '../../' : './';
    const active = entry ?? featured;
    const gallery = entries.map(item => card(item, item === active, assetPrefix, home)).join('\n');
    const index = entries.map((item, index) => `<a href="${home}wallpapers/${escape(item.id)}/" data-select="${escape(item.id)}"${item === active ? ' aria-current="true"' : ''}><span class="index-number">${String(index + 1).padStart(2, '0')}</span><span>${escape(item.name)}</span><span class="index-arrow" aria-hidden="true">↗</span></a>`).join('\n');
    return template.replace('{{metadata}}', metadata(entry, landingImageAlt)).replace('{{site-data}}', siteData).replace('{{gallery}}', gallery).replace('{{index}}', index).replaceAll('{{asset-prefix}}', assetPrefix).replaceAll('{{home}}', home);
  };
  for (const marker of ['{{metadata}}', '{{site-data}}', '{{gallery}}', '{{index}}', '{{asset-prefix}}', '{{home}}']) {
    if (!template.includes(marker)) { throw new Error(`The site template is missing ${marker}.`); }
  }
  const wallpaperOutput = path.join(output, 'wallpapers');
  await rm(wallpaperOutput, { recursive: true, force: true });
  await mkdir(wallpaperOutput, { recursive: true });
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[site.url, ...entries.map(entry => wallpaperUrl(entry.id))].map(url => `  <url><loc>${escape(url)}</loc></url>`).join('\n')}\n</urlset>\n`;
  await Promise.all([
    writeFile(path.join(output, 'index.html'), render()),
    writeFile(path.join(output, 'sitemap.xml'), sitemap),
    writeFile(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${site.url}sitemap.xml\n`),
    ...entries.map(async entry => {
      const directory = path.join(output, 'wallpapers', entry.id);
      await mkdir(directory, { recursive: true });
      await writeFile(path.join(directory, 'index.html'), render(entry));
    }),
    cp(path.join(root, 'site/styles.css'), path.join(output, 'styles.css')),
    cp(path.join(root, 'site/gallery.js'), path.join(output, 'gallery.js')),
    cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true }),
  ]);
  await readFile(path.join(output, site.image));
  for (const entry of catalog.backgrounds) {
    await readFile(path.join(output, socialImage(entry.id)));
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
