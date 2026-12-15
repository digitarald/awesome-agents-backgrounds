import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, card, escape, validate } from './build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const catalog = JSON.parse(await readFile(path.join(root, 'catalog.json'), 'utf8'));

function copy() { return structuredClone(catalog); }

function webp(data) {
  assert.equal(data.toString('ascii', 0, 4), 'RIFF');
  assert.equal(data.toString('ascii', 8, 12), 'WEBP');
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const chunk = data.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return { width: 1 + view.getUint32(24, true) % 0x1000000, height: 1 + view.getUint32(27, true) % 0x1000000, animated: Boolean(view.getUint8(20) & 2) };
  }
  if (chunk === 'VP8 ') {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, animated: false };
  }
  if (chunk === 'VP8L') {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, animated: false };
  }
  throw new Error(`Unknown WebP header ${chunk}`);
}

test('catalog contains unique IDs and files and all theme variants', () => {
  assert.equal(validate(copy()).backgrounds.length, 3);
  const duplicate = copy(); duplicate.backgrounds[1].id = duplicate.backgrounds[0].id;
  assert.throws(() => validate(duplicate), /duplicate background ID/);
  const missing = copy(); missing.backgrounds[0].variants.pop();
  assert.throws(() => validate(missing), /provide dark, light/);
  const unsafe = copy(); unsafe.backgrounds[0].variants[0].file = '../outside.webp';
  assert.throws(() => validate(unsafe), /invalid or duplicate file/);
  const frame = copy(); frame.backgrounds[2].variants[0].stillFrame = -1;
  assert.throws(() => validate(frame), /stillFrame must be a non-negative integer/);
  const socialFrame = copy(); socialFrame.backgrounds[2].variants[0].socialFrame = -1;
  assert.throws(() => validate(socialFrame), /socialFrame must be a non-negative integer/);
  const featured = copy(); featured.backgrounds[0].featured = true;
  assert.throws(() => validate(featured), /Only one wallpaper/);
});

test('catalog fields are escaped and distinct submitters receive credit', () => {
  const entry = copy().backgrounds[0];
  entry.name = 'A < B & C'; entry.submittedBy = 'another-user';
  const html = card(entry);
  assert.match(html, /A &lt; B &amp; C/);
  assert.match(html, /submitted by <a href="https:\/\/github.com\/another-user">@another-user<\/a>/);
  assert.equal(escape('<script>'), '&lt;script&gt;');
});

test('all files exist and full wallpapers, stills and previews have valid dimensions', async () => {
  for (const entry of catalog.backgrounds) {
    for (const variant of entry.variants) {
      for (const field of ['file', 'still', 'preview']) {
        const data = await readFile(path.join(root, 'assets', variant[field]));
        const info = webp(data);
        assert.deepEqual([info.width, info.height], field === 'preview' ? [960, 540] : [2560, 1440], variant[field]);
        if (field === 'file') { assert.equal(info.animated, true, variant.file); }
        if (field === 'still' || field === 'preview') { assert.equal(info.animated, false, variant[field]); }
      }
    }
  }
});

test('build emits accessible cards, working asset links and no template markers', async () => {
  const output = await build();
  const html = await readFile(path.join(output, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
  assert.match(html, /id="gallery".*tabindex="-1"/);
  assert.match(html, /aria-label="Preview theme"/);
  assert.equal((html.match(/aria-label="Wallpaper preview controls"/g) ?? []).length, 1);
  assert.match(html, /class="play" aria-pressed="false" aria-label="Play or pause preview"/);
  assert.match(html, /class="chat-toggle" aria-pressed="true" aria-label="Chat overlay"/);
  assert.equal((html.match(/class="chat-simulation" role="img" aria-label="Mock Agents chat initial screen over the wallpaper, for scale; not interactive\."/g) ?? []).length, catalog.backgrounds.length);
  for (const text of ['What’s the move?', 'This Computer', 'workspace', '>main</span>', 'Pitch your idea', 'Interactive', 'Allow all', 'Copilot Fusion', '>High</span>']) {
    assert.equal(html.split(text).length - 1, catalog.backgrounds.length, text);
  }
  assert.doesNotMatch(html, /class="mock-message"|Ask anything|<svg|mock-icons/);
  for (const icon of ['device-desktop', 'folder-compact', 'git-branch', 'sync', 'copilot', 'copilot-compact', 'chevron-left', 'add-compact', 'comment', 'settings-compact', 'mic-compact', 'voice-mode-compact']) {
    const occurrences = html.match(new RegExp(`class="mock-icon codicon codicon-${icon}(?: mock-[^"]+)?" aria-hidden="true"`, 'g')) ?? [];
    assert.equal(occurrences.length, catalog.backgrounds.length, icon);
  }
  assert.match(html, /class="codicon codicon-play" aria-hidden="true"/);
  assert.match(html, /href="assets\/codicon-LICENSE\.txt" title="Microsoft Codicons — CC BY 4\.0"/);
  assert.match(html, /prefers-reduced-motion|no-script/);
  assert.equal((html.match(/class="wallpaper"/g) ?? []).length, catalog.backgrounds.length);
  assert.match(html, /data-select="jelly-bop" aria-current="true"/);
  assert.match(html, /data-wallpaper="jelly-bop" data-variant="dark" data-active="true"/);
  assert.match(html, /id="how-to"/);
  assert.match(html, /href="vscode:\/\/settings\/chat\.agentSessions\.preferredDarkBackgroundImage"/);
  assert.match(html, /href="vscode-insiders:\/\/settings\/chat\.agentSessions\.preferredDarkBackgroundImage"/);
  for (const scheme of ['vscode', 'vscode-insiders']) {
    const link = html.match(new RegExp(`href="(${scheme}:\/\/agents\/new\?[^\"]+)"`));
    assert.ok(link, scheme);
    assert.equal(new URL(link[1]).searchParams.get('prompt'), 'Help me set up a background in the Agents window.');
  }
  for (const entry of catalog.backgrounds) {
    assert.match(html, new RegExp(`aria-labelledby="${entry.id}-title"`));
    for (const variant of entry.variants) {
      assert.ok(html.includes(`href="assets/${variant.file}" download`));
      assert.ok(html.includes(`href="assets/${variant.still}" download`));
    }
  }
  for (const file of ['styles.css', 'gallery.js', 'assets/favicon.svg', 'assets/codicon-LICENSE.txt', 'sitemap.xml', 'robots.txt']) {
    assert.ok((await readFile(path.join(output, file))).length > 0, file);
  }
  assert.equal((await readFile(path.join(output, 'assets/codicon.ttf'))).subarray(0, 4).toString('hex'), '00010000');
  const css = await readFile(path.join(output, 'styles.css'), 'utf8');
  assert.match(css, /font-family: codicon;\s+src: url\("assets\/codicon\.ttf"\) format\("truetype"\)/);
  for (const icon of ['device-desktop', 'folder-compact', 'git-branch', 'sync', 'copilot', 'copilot-compact', 'chevron-left', 'add-compact', 'comment', 'settings-compact', 'mic-compact', 'voice-mode-compact', 'play', 'debug-pause']) {
    assert.match(css, new RegExp(`\\.codicon-${icon}::before \\{ content: "\\\\e[0-9a-f]{3}"; \\}`), icon);
  }
});

function meta(html, key) {
  const tag = html.split('\n').find(line => line.includes(`="${key}"`));
  return tag?.match(/content="([^"]+)"/)?.[1];
}

function png(data) {
  assert.equal(data.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  return [data.readUInt32BE(16), data.readUInt32BE(20)];
}

test('landing and each wallpaper have unique static social metadata and images', async () => {
  const output = await build();
  const base = 'https://digitarald.github.io/awesome-agents-backgrounds/';
  const rootHtml = await readFile(path.join(output, 'index.html'), 'utf8');
  assert.equal(meta(rootHtml, 'og:title'), 'Awesome Agents Backgrounds');
  assert.equal(meta(rootHtml, 'og:url'), base);
  assert.equal(meta(rootHtml, 'og:image'), `${base}assets/social/landing.png`);
  assert.equal(meta(rootHtml, 'og:image:width'), '1200');
  assert.equal(meta(rootHtml, 'og:image:height'), '630');
  assert.equal(meta(rootHtml, 'twitter:card'), 'summary_large_image');
  assert.match(rootHtml, /data-share="gallery" href="\.\/"/);
  const sitemap = await readFile(path.join(output, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, new RegExp(`<loc>${base}</loc>`));
  assert.match(await readFile(path.join(output, 'robots.txt'), 'utf8'), new RegExp(`Sitemap: ${base}sitemap.xml`));
  const images = new Set();
  for (const entry of catalog.backgrounds) {
    const html = await readFile(path.join(output, 'wallpapers', entry.id, 'index.html'), 'utf8');
    const url = `${base}wallpapers/${entry.id}/`;
    const image = `${base}assets/social/${entry.id}.png`;
    assert.equal(meta(html, 'og:title'), `${entry.name} | Awesome Agents Backgrounds`);
    assert.equal(meta(html, 'og:description'), `${entry.tagline} ${entry.description}`);
    assert.equal(meta(html, 'og:url'), url);
    assert.equal(meta(html, 'og:image'), image);
    assert.equal(meta(html, 'og:image:alt'), `${entry.name}: ${entry.variants[0].alt}`);
    assert.equal(meta(html, 'twitter:image'), image);
    assert.equal(meta(html, 'twitter:url'), url);
    assert.match(html, new RegExp(`<link rel="canonical" href="${url}">`));
    assert.match(html, new RegExp(`data-wallpaper="${entry.id}" data-variant="dark" data-active="true"`));
    assert.match(html, new RegExp(`data-share="${entry.id}" href="\.\./\.\./wallpapers/${entry.id}/"`));
    assert.match(html, /href="\.\.\/\.\.\/styles\.css"/);
    assert.match(html, /src="\.\.\/\.\.\/assets\//);
    assert.match(html, /href="\.\.\/\.\.\/assets\//);
    assert.doesNotMatch(html, /\{\{[^}]+\}\}/);
    assert.match(sitemap, new RegExp(`<loc>${url}</loc>`));
    const data = await readFile(path.join(output, 'assets/social', `${entry.id}.png`));
    assert.deepEqual(png(data), [1200, 630]);
    assert.ok(data.length < 500_000);
    images.add(data.toString('base64'));
  }
  assert.equal(images.size, catalog.backgrounds.length);
  assert.deepEqual(png(await readFile(path.join(output, 'assets/social/landing.png'))), [1200, 630]);
});
