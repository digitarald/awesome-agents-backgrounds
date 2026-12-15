const root = document.documentElement;
const system = window.matchMedia('(prefers-color-scheme: light)');
const buttons = [...document.querySelectorAll('[data-theme]')].filter(element => element instanceof HTMLButtonElement);
const cards = [...document.querySelectorAll('[data-wallpaper]')];
const labels = { dark: 'Dark', light: 'Light', 'light-contrast': 'Light +' };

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
    card.image.src = `assets/${card.playing ? variant.file : variant.preview}`;
    card.dataset.variant = selected;
    card.querySelector('.preview-label').textContent = labels[selected];
  }
}

for (const card of cards) {
  card.variants = JSON.parse(card.querySelector('script').textContent);
  card.image = card.querySelector('.preview img');
  card.playing = false;
  const button = card.querySelector('.play');
  button.hidden = false;
  button.addEventListener('click', () => {
    card.playing = !card.playing;
    button.setAttribute('aria-pressed', String(card.playing));
    button.querySelector('.play-symbol path').setAttribute('d', card.playing ? 'M3 2h2v8H3z M7 2h2v8H7z' : 'M3 2l6 4-6 4z');
    button.querySelector('.play-label').textContent = card.playing ? 'Pause preview' : 'Play preview';
    card.image.src = `assets/${card.playing ? card.variant.file : card.variant.preview}`;
  });
  card.image.addEventListener('error', () => {
    if (card.playing) {
      card.playing = false;
      button.setAttribute('aria-pressed', 'false');
      button.querySelector('.play-symbol path').setAttribute('d', 'M3 2l6 4-6 4z');
      button.querySelector('.play-label').textContent = 'Retry preview';
      card.image.src = `assets/${card.variant.preview}`;
      button.title = 'The animation could not load. You can still download it below.';
    }
  });
}

for (const button of buttons) {
  button.addEventListener('click', () => selectTheme(button.dataset.theme));
}

system.addEventListener('change', () => {
  if (buttons.find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.theme === 'auto') {
    selectTheme('auto');
  }
});

selectTheme('auto');
