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
const preferenceKey = 'awesome-agents-preview';
const featuredCard = cards.find(card => card.dataset.active === 'true');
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

function updateImage(card) {
  const value = playing && card === activeCard && !card.failed;
  const source = `assets/${value ? card.variant.file : card.variant.preview}`;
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

function selectWallpaper(id, reveal = false) {
  const next = cards.find(card => card.dataset.wallpaper === id);
  if (!next) { return; }
  activeCard = next;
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
    download.href = `assets/${variant.file}`;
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

for (const link of index) {
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) { return; }
    event.preventDefault();
    selectWallpaper(link.dataset.select, true);
    if (location.hash !== link.hash) { history.pushState(null, '', link.hash); }
  });
}

function selectFromHash() {
  const id = location.hash.match(/^#art-([a-z0-9-]+)$/)?.[1];
  if (id && cards.some(card => card.dataset.wallpaper === id)) { selectWallpaper(id); }
  else if (!location.hash) { selectWallpaper(featuredCard.dataset.wallpaper); }
}

window.addEventListener('hashchange', selectFromHash);

const how = document.querySelector('#how-to');
for (const link of document.querySelectorAll('[data-how]')) {
  link.addEventListener('click', () => { how.open = true; });
}

system.addEventListener('change', () => {
  if (buttons.find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.theme === 'auto') {
    selectTheme('auto');
  }
});

activeCard = featuredCard;
selectTheme('auto');
selectFromHash();
root.dataset.simulation = String(simulation);
chat.setAttribute('aria-pressed', String(simulation));
toolbar.hidden = false;
root.dataset.enhanced = 'true';
