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
  dispatch(name) { this.listeners.get(name)?.({ preventDefault() {} }); }
  set src(value) { this.setAttribute('src', value); }
  set href(value) { this.setAttribute('href', value); }
  scrollIntoView() {}
}

function setup(storage = new Map(), hash = '') {
  const root = new Element();
  const toolbar = new Element();
  const stage = new Element();
  const how = new Element();
  const themes = ['auto', 'dark', 'light', 'light-contrast'].map(theme => new Element({ theme }));
  const settingsLinks = ['vscode', 'vscode-insiders'].map(backgroundSettings => new Element({ backgroundSettings }));
  const cards = catalog.backgrounds.map(entry => {
    const card = new Element({ wallpaper: entry.id, active: String(Boolean(entry.featured)) });
    card.querySelector('script').textContent = JSON.stringify(Object.fromEntries(entry.variants.map(variant => [variant.id, variant])));
    card.querySelector('h2').textContent = entry.name;
    card.querySelector('.preview img').src = `assets/${entry.variants[0].preview}`;
    return card;
  });
  const index = catalog.backgrounds.map(entry => {
    const link = new Element({ select: entry.id });
    link.hash = `#art-${entry.id}`;
    return link;
  });
  const document = {
    documentElement: root,
    querySelectorAll(selector) { return { '[data-theme]': themes, '[data-wallpaper]': cards, '[data-select]': index, '[data-background-settings]': settingsLinks, '[data-how]': [] }[selector]; },
    querySelector(selector) { return { '.preview-toolbar': toolbar, '.gallery-stage': stage, '#how-to': how }[selector]; }
  };
  const location = { hash };
  const window = new Element();
  window.matchMedia = () => ({ matches: false, addEventListener() {} });
  const history = { pushState(_state, _title, hash) { location.hash = hash; } };
  const sessionStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
  vm.runInNewContext(source, { document, window, history, location, sessionStorage, HTMLButtonElement: Element, console });
  return { root, toolbar, cards, index, themes, settingsLinks, storage, location, window };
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
  assert.equal(fixture.location.hash, '#art-axon-fern');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
  assert.equal(image(card(fixture, 'axon-fern')), 'assets/axon-fern-grid-dark-12x24.webp');
  assert.equal(image(card(fixture, 'jelly-bop')), 'assets/blobby-jelly-bop-dark-preview.webp');
  fixture.themes[2].dispatch('click');
  assert.equal(image(card(fixture, 'axon-fern')), 'assets/axon-fern-grid-light-12x24.webp');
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
  fixture.window.dispatch('hashchange');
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
  assert.equal(image(card(fixture, 'axon-fern')), 'assets/axon-fern-dark-preview.webp');
  play(fixture).dispatch('click');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'true');
  assert.equal(image(card(fixture, 'axon-fern')), 'assets/axon-fern-grid-dark-12x24.webp');
  play(fixture).dispatch('click');
  select(fixture, 'moon-jelly').dispatch('click');
  assert.equal(play(fixture).getAttribute('aria-pressed'), 'false');
  assert.equal(image(card(fixture, 'moon-jelly')), 'assets/moon-jelly-dark-preview.webp');
});
