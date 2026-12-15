import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../site/gallery.js', import.meta.url), 'utf8');
const catalog = JSON.parse(await readFile(new URL('../catalog.json', import.meta.url), 'utf8'));

class Element {
  constructor(dataset = {}) {
    this.dataset = dataset;
    this.attributes = new Map();
    this.children = new Map();
    this.listeners = new Map();
  }
  querySelector(selector) {
    if (!this.children.has(selector)) { this.children.set(selector, new Element()); }
    return this.children.get(selector);
  }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }
  addEventListener(name, listener) { this.listeners.set(name, listener); }
  dispatch(name) { return this.listeners.get(name)?.({ preventDefault() {} }); }
  set src(value) { this.setAttribute('src', value); }
  set href(value) { this.setAttribute('href', value); }
  get href() { return this.getAttribute('href'); }
  scrollIntoView() {}
}

function setup(storage = new Map(), hash = '', pathname = '/') {
  const root = new Element({ featured: 'jelly-bop', siteTitle: 'Awesome Agents Backgrounds', siteDescription: 'Gallery description', siteImage: 'https://example.com/landing.png', siteImageAlt: 'Gallery art', siteUrl: 'https://example.com/' });
  const toolbar = new Element();
  const stage = new Element();
  const how = new Element();
  const themes = ['auto', 'dark', 'light', 'light-contrast'].map(theme => new Element({ theme }));
  const settingsLinks = ['vscode', 'vscode-insiders'].map(backgroundSettings => new Element({ backgroundSettings }));
  const cards = catalog.backgrounds.map(entry => {
    const card = new Element({ wallpaper: entry.id, active: String(Boolean(entry.featured)), socialDescription: entry.description, socialImage: `https://example.com/${entry.id}.png`, socialAlt: entry.variants[0].alt });
    card.querySelector('script').textContent = JSON.stringify(Object.fromEntries(entry.variants.map(variant => [variant.id, variant])));
    card.querySelector('h2').textContent = entry.name;
    card.querySelector('.preview img').src = `assets/${entry.variants[0].preview}`;
    return card;
  });
  const index = catalog.backgrounds.map(entry => {
    const link = new Element({ select: entry.id });
    link.href = `/wallpapers/${entry.id}/`;
    return link;
  });
  const shareLinks = [{ dataset: { share: 'gallery' } }, { dataset: { share: 'axon-fern' } }].map(({ dataset }) => new Element(dataset));
  const elements = new Map();
  const document = {
    documentElement: root,
    querySelectorAll(selector) { return { '[data-theme]': themes, '[data-wallpaper]': cards, '[data-select]': index, '[data-background-settings]': settingsLinks, '[data-how]': [], '[data-share]': shareLinks }[selector] ?? []; },
    querySelector(selector) {
      const known = { '.preview-toolbar': toolbar, '.gallery-stage': stage, '#how-to': how }[selector];
      if (known) { return known; }
      if (!elements.has(selector)) { elements.set(selector, new Element()); }
      return elements.get(selector);
    }
  };
  const location = { hash, pathname };
  const window = new Element();
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  window.clearTimeout = () => {};
  window.setTimeout = () => 1;
  const history = {
    pushState(_state, _title, target) { const url = new URL(target, 'https://example.com'); location.pathname = url.pathname; location.hash = url.hash; },
    replaceState(_state, _title, target) { this.pushState(_state, _title, target); }
  };
  const sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  const navigator = { clipboard: { async writeText(value) { navigator.copied = value; } } };
  vm.runInNewContext(source, { document, window, history, location, sessionStorage, navigator, HTMLButtonElement: Element, console });
  return { root, toolbar, cards, index, themes, settingsLinks, storage, location, window, document, navigator, shareLinks };
}

const play = fixture => fixture.toolbar.querySelector('.play');
const playIcon = fixture => play(fixture).querySelector('.play-symbol .codicon').getAttribute('class');
const chat = fixture => fixture.toolbar.querySelector('.chat-toggle');
const card = (fixture, id) => fixture.cards.find(element => element.dataset.wallpaper === id);
const image = element => element.querySelector('.preview img').getAttribute('src');
const select = (fixture, id) => fixture.index.find(element => element.dataset.select === id);

test('playback and chat overlay follow wallpaper and theme navigation', () => {
  const fixture = setup();
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'false');
  assert.equal(playIcon(fixture), 'codicon codicon-play');
  assert.equal(chat(fixture).getAttribute('aria-pressed'), 'true');
  play(fixture).dispatch('click');
  assert.equal(playIcon(fixture), 'codicon codicon-debug-pause');
  select(fixture, 'axon-fern').dispatch('click');
  assert.equal(fixture.location.pathname, '/wallpapers/axon-fern/');
  assert.equal(fixture.location.hash, '');
  assert.equal(fixture.document.title, 'Axon Fern | Awesome Agents Backgrounds');
  assert.equal(fixture.document.querySelector('link[rel="canonical"]').getAttribute('href'), 'https://example.com/wallpapers/axon-fern/');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
  assert.equal(image(card(fixture, 'axon-fern')), '/assets/axon-fern-grid-dark-12x24.webp');
  assert.equal(image(card(fixture, 'jelly-bop')), '/assets/blobby-jelly-bop-dark-preview.webp');
  fixture.themes[2].dispatch('click');
  assert.equal(image(card(fixture, 'axon-fern')), '/assets/axon-fern-grid-light-12x24.webp');
  assert.deepEqual(fixture.settingsLinks.map(link => link.getAttribute('href')), ['vscode://settings/chat.agentSessions.preferredLightBackgroundImage', 'vscode-insiders://settings/chat.agentSessions.preferredLightBackgroundImage']);
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
  chat(fixture).dispatch('click');
  select(fixture, 'moon-jelly').dispatch('click');
  assert.equal(chat(fixture).getAttribute('aria-pressed'), 'false');
  assert.equal(fixture.root.dataset.simulation, 'false');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
  assert.deepEqual(JSON.parse(fixture.storage.get('awesome-agents-preview')), { playing: true, simulation: false });
  fixture.location.hash = '#gallery';
  fixture.window.dispatch('hashchange');
  assert.equal(card(fixture, 'moon-jelly').dataset.active, 'true');
  fixture.location.hash = '';
  fixture.location.pathname = '/';
  fixture.window.dispatch('popstate');
  assert.equal(fixture.document.title, 'Awesome Agents Backgrounds');
  assert.equal(card(fixture, 'jelly-bop').dataset.active, 'true');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
});

test('tab preferences survive reload and a failed animation can be retried', () => {
  const storage = new Map([['awesome-agents-preview', JSON.stringify({ playing: true, simulation: false })]]);
  const fixture = setup(storage, '#art-axon-fern');
  assert.equal(card(fixture, 'axon-fern').dataset.active, 'true');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
  assert.equal(chat(fixture).getAttribute('aria-pressed'), 'false');
  card(fixture, 'axon-fern').querySelector('.preview img').dispatch('error');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'false');
  assert.equal(playIcon(fixture), 'codicon codicon-play');
  assert.equal(play(fixture).querySelector('.play-label').textContent, 'Retry preview');
  assert.equal(image(card(fixture, 'axon-fern')), '/assets/axon-fern-dark-preview.webp');
  play(fixture).dispatch('click');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
  assert.equal(image(card(fixture, 'axon-fern')), '/assets/axon-fern-grid-dark-12x24.webp');
  play(fixture).dispatch('click');
  select(fixture, 'moon-jelly').dispatch('click');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'false');
  assert.equal(image(card(fixture, 'moon-jelly')), '/assets/moon-jelly-dark-preview.webp');
});

test('deep links select wallpaper metadata and legacy anchors migrate to clean URLs', () => {
  const fixture = setup(new Map(), '', '/wallpapers/moon-jelly/');
  assert.equal(card(fixture, 'moon-jelly').dataset.active, 'true');
  assert.equal(fixture.document.title, 'Moon Jelly | Awesome Agents Backgrounds');
  assert.equal(fixture.document.querySelector('meta[property="og:image"]').getAttribute('content'), 'https://example.com/moon-jelly.png');
  assert.equal(fixture.document.querySelector('meta[name="twitter:image"]').getAttribute('content'), 'https://example.com/moon-jelly.png');
  assert.equal(fixture.document.querySelector('meta[name="twitter:url"]').getAttribute('content'), 'https://example.com/wallpapers/moon-jelly/');
  const legacy = setup(new Map(), '#art-axon-fern');
  assert.equal(legacy.location.pathname, '/wallpapers/axon-fern/');
  assert.equal(legacy.location.hash, '');
  assert.equal(legacy.document.querySelector('link[rel="canonical"]').getAttribute('href'), 'https://example.com/wallpapers/axon-fern/');
  const deployed = setup(new Map(), '', '/awesome-agents-backgrounds/wallpapers/axon-fern/');
  assert.equal(select(deployed, 'moon-jelly').href, '/awesome-agents-backgrounds/wallpapers/moon-jelly/');
  assert.equal(image(card(deployed, 'axon-fern')), '/awesome-agents-backgrounds/assets/axon-fern-dark-preview.webp');
});

test('share links copy clean gallery and wallpaper URLs', async () => {
  const fixture = setup();
  assert.equal(fixture.shareLinks[0].href, '/');
  assert.equal(fixture.shareLinks[1].href, '/wallpapers/axon-fern/');
  await fixture.shareLinks[1].dispatch('click');
  assert.equal(fixture.navigator.copied, '/wallpapers/axon-fern/');
  assert.equal(fixture.document.querySelector('#share-status').textContent, 'Link copied.');
  await fixture.shareLinks[0].dispatch('click');
  assert.equal(fixture.navigator.copied, '/');
});
