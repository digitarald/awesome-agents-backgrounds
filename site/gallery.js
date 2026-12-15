const root = document.documentElement;
const system = window.matchMedia('(prefers-color-scheme: light)');
const buttons = [...document.querySelectorAll('[data-theme]')].filter(element => element instanceof HTMLButtonElement);
const cards = [...document.querySelectorAll('[data-wallpaper]')];
const labels = { dark: 'Dark', light: 'Light', 'light-contrast': 'Light +' };
const index = [...document.querySelectorAll('[data-select]')];
const settingsLinks = [...document.querySelectorAll('[data-background-settings]')];
const toolbar = document.querySelector('.preview-toolbar');
const play = toolbar.querySelector('.play');
const chat = toolbar.querySelector('.chat-toggle');
const stage = document.querySelector('.gallery-stage');
const shareStatus = document.querySelector('#share-status');
const basePath = location.pathname.replace(/wallpapers\/[^/]+\/?$/, '').replace(/\/?$/, '/');
const preferenceKey = 'awesome-agents-preview';
const featuredCard = cards.find(card => card.dataset.wallpaper === root.dataset.featured) ?? cards.find(card => card.dataset.active === 'true');
let statusTimer;
let playing = false;
let simulation = true;
let activeCard;

try {
  const preferences = JSON.parse(sessionStorage.getItem(preferenceKey));
  if (typeof preferences?.playing === 'boolean') { playing = preferences.playing; }
  if (typeof preferences?.simulation === 'boolean') { simulation = preferences.simulation; }
} catch (error) {
  console.warn('Could not read preview preferences for this tab.', error);
}

function savePreferences() {
  try {
    sessionStorage.setItem(preferenceKey, JSON.stringify({ playing, simulation }));
  } catch (error) {
    console.warn('Could not save preview preferences for this tab.', error);
  }
}

function updatePlayButton() {
  const failed = activeCard?.failed;
  const playingNow = Boolean(activeCard?.playing);
  play.setAttribute('aria-pressed', String(playingNow));
  play.setAttribute('aria-label', `Play or pause ${activeCard ? activeCard.querySelector('h2').textContent : ''} preview`);
  play.querySelector('.play-symbol .codicon').setAttribute('class', `codicon ${playingNow ? 'codicon-debug-pause' : 'codicon-play'}`);
  play.querySelector('.play-label').textContent = failed ? 'Retry preview' : playingNow ? 'Pause preview' : 'Play preview';
  if (failed) {
    play.title = 'The animation could not load. You can retry or download it below.';
  } else {
    play.removeAttribute('title');
  }
}

function assetUrl(file) { return `${basePath}assets/${file}`; }
function wallpaperPath(id) { return `${basePath}wallpapers/${id}/`; }

function updateMetadata(card) {
  const title = card ? `${card.querySelector('h2').textContent} | ${root.dataset.siteTitle}` : root.dataset.siteTitle;
  const description = card ? card.dataset.socialDescription : root.dataset.siteDescription;
  const image = card ? card.dataset.socialImage : root.dataset.siteImage;
  const alt = card ? card.dataset.socialAlt : root.dataset.siteImageAlt;
  const url = card ? `${root.dataset.siteUrl}wallpapers/${card.dataset.wallpaper}/` : root.dataset.siteUrl;
  document.title = title;
  for (const [selector, value] of [
    ['meta[name="description"]', description], ['meta[property="og:title"]', title], ['meta[property="og:description"]', description],
    ['meta[property="og:url"]', url], ['meta[property="og:image"]', image], ['meta[property="og:image:alt"]', alt],
    ['meta[name="twitter:title"]', title], ['meta[name="twitter:description"]', description], ['meta[name="twitter:image"]', image], ['meta[name="twitter:image:alt"]', alt], ['meta[name="twitter:url"]', url]
  ]) { document.querySelector(selector).setAttribute('content', value); }
  document.querySelector('link[rel="canonical"]').setAttribute('href', url);
}

function updateImage(card) {
  const value = playing && card === activeCard && !card.failed;
  const source = assetUrl(value ? card.variant.file : card.variant.preview);
  card.playing = value;
  if (card.image.getAttribute('src') !== source) { card.image.src = source; }
}

function setPlaying(value) {
  playing = value;
  if (playing && activeCard) { activeCard.failed = false; }
  updateImage(activeCard);
  updatePlayButton();
  savePreferences();
}

function setSimulation(value) {
  simulation = value;
  root.dataset.simulation = String(value);
  chat.setAttribute('aria-pressed', String(value));
  savePreferences();
}

function selectWallpaper(id, reveal = false, shared = false) {
  const next = cards.find(card => card.dataset.wallpaper === id);
  if (!next) { return; }
  activeCard = next;
  updateMetadata(shared ? next : undefined);
  for (const card of cards) {
    const active = card === activeCard;
    card.dataset.active = String(active);
    if (active) { card.failed = false; }
    updateImage(card);
  }
  for (const link of index) {
    if (link.dataset.select === id) { link.setAttribute('aria-current', 'true'); }
    else { link.removeAttribute('aria-current'); }
  }
  toolbar.querySelector('.preview-title').textContent = activeCard.querySelector('h2').textContent;
  updatePlayButton();
  if (reveal && window.matchMedia('(max-width: 660px)').matches) {
    stage.scrollIntoView({ block: 'start' });
  }
}

function selectTheme(theme) {
  const selected = theme === 'auto' ? (system.matches ? 'light-contrast' : 'dark') : theme;
  root.dataset.theme = selected;
  if (theme === 'auto') {
    delete root.dataset.userTheme;
  } else {
    root.dataset.userTheme = selected;
  }
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.dataset.theme === theme));
  }
  for (const card of cards) {
    const variant = card.variants[selected];
    if (!variant) { continue; }
    card.variant = variant;
    card.image.alt = variant.alt;
    card.failed = false;
    updateImage(card);
    card.dataset.variant = selected;
    card.querySelector('.preview-label').textContent = labels[selected];
    const download = card.querySelector('.download');
    download.href = assetUrl(variant.file);
    download.setAttribute('aria-label', `Download ${card.querySelector('h2').textContent} (current theme)`);
  }
  toolbar.querySelector('.preview-theme').textContent = labels[selected];
  const setting = selected === 'dark' ? 'chat.agentSessions.preferredDarkBackgroundImage' : 'chat.agentSessions.preferredLightBackgroundImage';
  for (const link of settingsLinks) {
    link.href = `${link.dataset.backgroundSettings}://settings/${setting}`;
    link.title = `Open the ${selected === 'dark' ? 'dark' : 'light'} background setting in ${link.dataset.backgroundSettings === 'vscode' ? 'VS Code' : 'VS Code Insiders'}.`;
  }
  updatePlayButton();
}

for (const card of cards) {
  card.variants = JSON.parse(card.querySelector('script').textContent);
  card.image = card.querySelector('.preview img');
  card.playing = false;
  card.failed = false;
  card.image.addEventListener('error', () => {
    if (card.playing && card === activeCard) {
      card.failed = true;
      updateImage(card);
      updatePlayButton();
    }
  });
}

play.addEventListener('click', () => setPlaying(!activeCard.playing));
chat.addEventListener('click', () => setSimulation(!simulation));

for (const button of buttons) {
  button.addEventListener('click', () => selectTheme(button.dataset.theme));
}

for (const link of document.querySelectorAll('a[href*="assets/"]')) {
  const href = link.getAttribute('href');
  link.href = assetUrl(href.slice(href.indexOf('assets/') + 'assets/'.length));
}

for (const link of index) {
  link.href = wallpaperPath(link.dataset.select);
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
    event.preventDefault();
    if (location.pathname !== wallpaperPath(link.dataset.select)) { history.pushState(null, '', wallpaperPath(link.dataset.select)); }
    selectWallpaper(link.dataset.select, true, true);
  });
}

for (const link of document.querySelectorAll('[data-share]')) {
  link.href = link.dataset.share === 'gallery' ? basePath : wallpaperPath(link.dataset.share);
  link.addEventListener('click', async event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !navigator.clipboard?.writeText) { return; }
    event.preventDefault();
    window.clearTimeout(statusTimer);
    try {
      await navigator.clipboard.writeText(link.href);
      shareStatus.textContent = 'Link copied.';
      statusTimer = window.setTimeout(() => { shareStatus.textContent = ''; }, 3000);
    } catch (error) {
      console.warn('Could not copy the share link.', error);
      shareStatus.textContent = 'Couldn’t copy. Open the link in a new tab to copy it from the address bar.';
    }
  });
}

function selectFromLocation() {
  const path = location.pathname.match(/\/wallpapers\/([a-z0-9-]+)\/?$/)?.[1];
  const hash = location.hash.match(/^#art-([a-z0-9-]+)$/)?.[1];
  if (path && cards.some(card => card.dataset.wallpaper === path)) { selectWallpaper(path, false, true); }
  else if (hash && cards.some(card => card.dataset.wallpaper === hash)) {
    history.replaceState(null, '', wallpaperPath(hash));
    selectWallpaper(hash, false, true);
  } else if (!location.hash) { selectWallpaper(featuredCard.dataset.wallpaper); }
}

window.addEventListener('hashchange', selectFromLocation);
window.addEventListener('popstate', selectFromLocation);

const how = document.querySelector('#how-to');
for (const link of document.querySelectorAll('[data-how]')) {
  link.addEventListener('click', () => { how.open = true; });
}

system.addEventListener('change', () => {
  if (buttons.find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.theme === 'auto') {
    selectTheme('auto');
  }
});

document.querySelector('.brand').href = basePath;
activeCard = featuredCard;
selectTheme('auto');
selectFromLocation();
root.dataset.simulation = String(simulation);
chat.setAttribute('aria-pressed', String(simulation));
toolbar.hidden = false;
root.dataset.enhanced = 'true';
