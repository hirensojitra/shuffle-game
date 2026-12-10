// Theme metadata: the parts of a theme that live in JavaScript
// (browser chrome colour, sound voice, confetti material).

export const THEMES = [
  {
    id: 'midnight',
    name: 'Midnight',
    blurb: 'Low light, glassy tiles, the original pink.',
    chrome: '#121019',
    voice: 'glass',
    confetti: { shape: 'spark', colors: ['#ff80b5', '#a898ff', '#ffc861', '#f3eef8'] },
  },
  {
    id: 'paper',
    name: 'Paper',
    blurb: 'Cream stock, ink lines and a red pencil.',
    chrome: '#efe7d7',
    voice: 'wood',
    confetti: { shape: 'strip', colors: ['#d6452a', '#23467d', '#1f1b16', '#faf6ee'] },
  },
  {
    id: 'arcade',
    name: 'Arcade',
    blurb: 'Insert coin. Bevelled blocks and scanlines.',
    chrome: '#17133b',
    voice: 'chip',
    confetti: { shape: 'pixel', colors: ['#ffd23f', '#ff4f6d', '#3be6b8', '#fff4d6'] },
  },
  {
    id: 'riso',
    name: 'Riso',
    blurb: 'Two inks, slightly off register.',
    chrome: '#f4eee3',
    voice: 'boop',
    confetti: { shape: 'dot', colors: ['#ff4fa3', '#1d3f9e', '#ffd60a'] },
  },
  {
    id: 'grove',
    name: 'Grove',
    blurb: 'Clay, moss and slow mornings.',
    chrome: '#e2e5d5',
    voice: 'marimba',
    confetti: { shape: 'leaf', colors: ['#6a8838', '#bd5a2c', '#d6962a', '#9fb37a'] },
  },
];

export function getTheme(id) {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function applyTheme(id) {
  const theme = getTheme(id);
  document.documentElement.setAttribute('data-theme', theme.id);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme.chrome);
  return theme;
}
