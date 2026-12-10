// Shuffle: app controller. Screens, flows, timer, saving, input and dialogs.

import { Puzzle, shuffleTiles } from './engine.js';
import { solve, nextMove } from './solver.js';
import { Board, Attract } from './board.js';
import { THEMES, getTheme, applyTheme } from './themes.js';
import { ARTWORKS } from './art.js';
import {
  CATEGORIES,
  picturesIn,
  samePicture,
  categoryOf,
  randomPicture,
  nextPicture,
  thumbUrl,
  loadPicture,
  processUpload,
} from './images.js';
import { Sound } from './audio.js';
import { Confetti, vibrate, canVibrate } from './fx.js';
import * as store from './storage.js';

const LEVELS = { 3: 'Easy', 4: 'Classic', 5: 'Hard', 6: 'Master' };
// Par is the solver's path length times this. Beat par for three stars.
const PAR_FACTOR = { 3: 2.2, 4: 1.6, 5: 1.5, 6: 1.4 };
// Each theme's home screen shows a different Original solving itself.
const ATTRACT_ART = { midnight: 'tidewater', paper: 'bauhaus', arcade: 'orbit', riso: 'ripple', grove: 'meadow' };

const $ = (sel) => document.querySelector(sel);
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));

const state = {
  settings: store.loadSettings(),
  stats: store.loadStats(),
  screen: 'home',
  game: null,
  setup: null,
  upload: null,
  loadToken: 0,
};

const sound = new Sound();
const confetti = new Confetti($('#fx'));
let board;
let attract;

const el = {
  home: $('#screen-home'),
  game: $('#screen-game'),
  stage: $('#stage'),
  setup: $('#setupDialog'),
  settings: $('#settingsDialog'),
  records: $('#recordsDialog'),
  pause: $('#pauseDialog'),
  win: $('#winDialog'),
  confirm: $('#confirmDialog'),
};

// ---------- helpers ----------

function fmtTime(ms) {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function sizeLabel(n) {
  return `${n}×${n}`;
}

let toastTimer = 0;
function toast(text, ms = 2800) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-visible'), ms);
}

function announce(text) {
  const live = $('#live');
  live.textContent = '';
  requestAnimationFrame(() => {
    live.textContent = text;
  });
}

function saveSettings() {
  store.saveSettings(state.settings);
}

// ---------- dialogs ----------

const closing = new WeakSet();

function openDialog(d) {
  if (d.open) return;
  d.classList.remove('is-closing');
  d.showModal();
}

function closeDialog(d) {
  return new Promise((resolve) => {
    if (!d.open || closing.has(d)) return resolve();
    if (reducedMotion()) {
      d.close();
      return resolve();
    }
    closing.add(d);
    d.classList.add('is-closing');
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      closing.delete(d);
      d.classList.remove('is-closing');
      d.close();
      resolve();
    };
    d.addEventListener('animationend', done, { once: true });
    setTimeout(done, 260);
  });
}

function anyDialogOpen() {
  return [...document.querySelectorAll('dialog')].some((d) => d.open);
}

async function closeAllDialogs() {
  await Promise.all([...document.querySelectorAll('dialog')].map((d) => closeDialog(d)));
}

// What dismissing (Esc, backdrop, close button) means for each dialog.
function dismiss(d) {
  if (d === el.pause) return resume();
  if (d === el.confirm) return answerConfirm(false);
  return closeDialog(d);
}

let confirmResolve = null;
function ask({ title, text, yes = 'Continue', no = 'Cancel' }) {
  $('#confirmTitle').textContent = title;
  $('#confirmText').textContent = text;
  $('#confirmYes').textContent = yes;
  $('#confirmNo').textContent = no;
  openDialog(el.confirm);
  return new Promise((resolve) => {
    confirmResolve = resolve;
  });
}

function answerConfirm(yes) {
  closeDialog(el.confirm);
  if (confirmResolve) confirmResolve(yes);
  confirmResolve = null;
}

// ---------- screens ----------

function showScreen(name) {
  state.screen = name;
  const show = name === 'home' ? el.home : el.game;
  const hide = name === 'home' ? el.game : el.home;
  hide.hidden = true;
  show.hidden = false;
  show.classList.remove('is-entering');
  void show.offsetWidth;
  show.classList.add('is-entering');
  if (name === 'home') {
    updatePlayButton();
    attract.start();
  } else {
    attract.stop();
    sizeBoard();
    requestAnimationFrame(() => $('#board').focus({ preventScroll: true }));
  }
}

function enterGameScreen() {
  if (state.screen !== 'game') {
    history.pushState({ screen: 'game' }, '');
    showScreen('game');
  }
}

function goHome() {
  if (history.state && history.state.screen === 'game') history.back();
  else leaveGame();
}

function leaveGame() {
  const g = state.game;
  if (g) {
    pauseTimer();
    g.paused = false;
    if (!g.solved) persist();
  }
  board.clearHint();
  board.setPeek(false);
  closeAllDialogs();
  showScreen('home');
}

// ---------- theme ----------

function setTheme(id, { quiet = false } = {}) {
  const theme = applyTheme(id);
  state.settings.theme = theme.id;
  saveSettings();
  sound.setVoice(theme.voice);
  document.querySelectorAll('[data-theme-id]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.themeId === theme.id));
  });
  $('#themeName').textContent = theme.name;
  setAttractArt(theme.id);
  if (!quiet) {
    sound.play('tap');
    announce(`${theme.name} theme`);
  }
}

function buildThemePickers() {
  const swatches = $('#homeSwatches');
  const cards = $('#themeCards');
  for (const t of THEMES) {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'swatch';
    sw.setAttribute('role', 'radio');
    sw.setAttribute('aria-label', `${t.name} theme`);
    sw.dataset.themeId = t.id;
    sw.innerHTML = `<span class="swatch-chip" data-theme="${t.id}"></span>`;
    swatches.append(sw);

    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'theme-card';
    card.setAttribute('role', 'radio');
    card.dataset.themeId = t.id;
    card.innerHTML = `
      <span class="theme-ring"><span class="theme-preview" data-theme="${t.id}">
        <span class="theme-preview-name">${t.name}</span>
        <span class="theme-preview-board">${'<i></i>'.repeat(9)}</span>
      </span></span>
      <span class="theme-card-blurb">${t.blurb}</span>`;
    cards.append(card);
  }
  const pick = (e) => {
    const b = e.target.closest('[data-theme-id]');
    if (b) setTheme(b.dataset.themeId);
  };
  swatches.addEventListener('click', pick);
  cards.addEventListener('click', pick);
  // Arrow keys move through a radio group.
  for (const group of [swatches, cards]) {
    group.addEventListener('keydown', (e) => {
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();
      const i = THEMES.findIndex((t) => t.id === state.settings.theme);
      const next = THEMES[(i + dir + THEMES.length) % THEMES.length];
      setTheme(next.id);
      group.querySelector(`[data-theme-id="${next.id}"]`).focus();
    });
  }
}

async function setAttractArt(themeId) {
  const id = ATTRACT_ART[themeId] || 'bauhaus';
  if (attract.artId === id) return;
  attract.artId = id;
  const pic = await loadPicture({ kind: 'art', id });
  if (attract.artId === id) attract.setPicture(pic);
}

// ---------- home ----------

function savedGame() {
  if (state.game && !state.game.solved) return state.game;
  return store.loadGame();
}

function updatePlayButton() {
  const saved = savedGame();
  const label = $('#playLabel');
  const meta = $('#playMeta');
  if (saved && (saved.moves > 0 || saved === state.game)) {
    label.textContent = 'Continue';
    meta.textContent = `${sizeLabel(saved.n)} · ${saved.moves} moves · ${fmtTime(currentElapsed(saved))}`;
  } else {
    const n = state.settings.size;
    const cat = CATEGORIES.find((c) => c.id === state.settings.category);
    label.textContent = 'Play';
    meta.textContent = `${sizeLabel(n)} · ${LEVELS[n]}${cat ? ` · ${cat.label}` : ''}`;
  }
}

function play() {
  if (state.game && !state.game.solved) {
    enterGameScreen();
    return;
  }
  const saved = store.loadGame();
  if (saved && saved.moves > 0) {
    restore(saved);
    return;
  }
  const n = state.settings.size;
  let picture;
  if (state.settings.category === 'upload' && state.upload) picture = state.upload;
  else picture = randomPicture(state.settings.category === 'upload' ? 'nature' : state.settings.category, state.settings.picture);
  startNew(n, picture);
}

// ---------- setup sheet ----------

function openSetup() {
  const cat = state.settings.category === 'upload' && !state.upload ? 'nature' : state.settings.category;
  let picture = null;
  if (cat === 'upload') picture = state.upload;
  else picture = randomPicture(cat, state.game?.picture);
  state.setup = { size: state.settings.size, category: cat === 'upload' ? 'nature' : cat, picture };
  renderSizes();
  renderChips();
  renderGallery();
  openDialog(el.setup);
}

function renderSizes() {
  const wrap = $('#sizeOptions');
  wrap.replaceChildren();
  for (const n of store.SIZES) {
    const best = state.stats.sizes[n].bestTime;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'size-opt';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(n === state.setup.size));
    b.dataset.size = n;
    b.innerHTML = `
      <span class="size-mini" style="--n:${n}" aria-hidden="true">${'<i></i>'.repeat(n * n)}</span>
      <span class="size-name">${LEVELS[n]}</span>
      <span class="size-dims">${sizeLabel(n)}</span>
      <span class="size-best num">${best !== null ? `Best ${fmtTime(best)}` : ''}</span>`;
    wrap.append(b);
  }
}

function renderChips() {
  const wrap = $('#categoryChips');
  wrap.replaceChildren();
  for (const c of CATEGORIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', String(c.id === state.setup.category));
    b.dataset.category = c.id;
    b.textContent = c.label;
    wrap.append(b);
  }
}

function picButton(p) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'pic is-loading';
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-checked', String(samePicture(p, state.setup.picture)));
  b.setAttribute('aria-label', p.title || 'Picture');
  b.picture = p;
  const img = document.createElement('img');
  img.alt = '';
  img.decoding = 'async';
  img.loading = 'lazy';
  img.onload = () => {
    img.classList.add('is-loaded');
    b.classList.remove('is-loading');
  };
  img.onerror = () => {
    b.classList.remove('is-loading');
    b.classList.add('is-broken');
  };
  thumbUrl(p).then((url) => {
    img.src = url;
  });
  b.append(img);
  b.insertAdjacentHTML('beforeend', '<span class="pic-check" aria-hidden="true"><svg class="icon"><use href="#i-check"/></svg></span>');
  return b;
}

function renderGallery() {
  const wrap = $('#gallery');
  wrap.replaceChildren();
  const up = document.createElement('button');
  up.type = 'button';
  up.className = 'pic pic-upload';
  up.dataset.action = 'upload';
  up.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-upload"/></svg><span>Your photo</span>';
  wrap.append(up);
  if (state.upload) wrap.append(picButton(state.upload));
  for (const p of picturesIn(state.setup.category)) wrap.append(picButton(p));
}

function selectPicture(p) {
  state.setup.picture = p;
  document.querySelectorAll('#gallery .pic[role="radio"]').forEach((b) => {
    b.setAttribute('aria-checked', String(samePicture(b.picture, p)));
  });
}

function bindSetup() {
  $('#sizeOptions').addEventListener('click', (e) => {
    const b = e.target.closest('.size-opt');
    if (!b) return;
    state.setup.size = Number(b.dataset.size);
    document.querySelectorAll('.size-opt').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    sound.play('tap');
  });
  $('#categoryChips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    state.setup.category = b.dataset.category;
    document.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    renderGallery();
    sound.play('tap');
  });
  $('#gallery').addEventListener('click', (e) => {
    const b = e.target.closest('.pic[role="radio"]');
    if (!b) return;
    selectPicture(b.picture);
    sound.play('tap');
  });
  $('#uploadInput').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const pic = await processUpload(file);
      state.upload = pic;
      renderGallery();
      selectPicture(pic);
      toast('Photo ready. Pick a grid and start.');
    } catch {
      toast('That file could not be opened as a picture.');
    }
  });
}

function surprise() {
  const cats = CATEGORIES.map((c) => c.id);
  const cat = cats[Math.floor(Math.random() * cats.length)];
  state.setup.category = cat;
  state.setup.picture = randomPicture(cat, state.setup.picture);
  renderChips();
  renderGallery();
  const chosen = [...document.querySelectorAll('#gallery .pic[role="radio"]')].find((b) => samePicture(b.picture, state.setup.picture));
  if (chosen) chosen.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  document.querySelector('#categoryChips [aria-selected="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  sound.play('hint');
}

async function startFromSetup() {
  const { size, picture, category } = state.setup;
  const pic = picture || randomPicture(category);
  const g = state.game;
  if (g && !g.solved && g.moves > 0) {
    const ok = await ask({
      title: 'Start a new puzzle?',
      text: `Your ${sizeLabel(g.n)} in progress (${g.moves} moves) will be replaced.`,
      yes: 'Start new',
      no: 'Keep it',
    });
    if (!ok) return;
  }
  startNew(size, pic);
}

// ---------- game lifecycle ----------

function computePar(tiles, n) {
  return Math.ceil(solve(tiles, n).length * PAR_FACTOR[n]);
}

function computeStars(g) {
  let stars = g.moves <= g.par ? 3 : g.moves <= g.par * 2 ? 2 : 1;
  if (g.hints > 0) stars = Math.min(stars, 2);
  return stars;
}

function newGameState(n, picture, tiles, extra = {}) {
  return {
    n,
    puzzle: new Puzzle(n, tiles),
    picture,
    image: null,
    moves: 0,
    elapsed: 0,
    resumedAt: 0,
    running: false,
    paused: false,
    solved: false,
    ready: false,
    hints: 0,
    par: computePar(tiles, n),
    numbers: state.settings.numbers,
    ...extra,
  };
}

// Load a picture; if a photo will not load (offline), fall back to an Original.
async function resolvePicture(picture) {
  try {
    return { picture, image: await loadPicture(picture) };
  } catch {
    const art = ARTWORKS[Math.floor(Math.random() * ARTWORKS.length)];
    const fallback = { kind: 'art', id: art.id, title: art.title };
    toast('That photo would not load, so here is one of our Originals.', 3600);
    return { picture: fallback, image: await loadPicture(fallback) };
  }
}

function setGameChrome(g) {
  $('#gameSize').textContent = sizeLabel(g.n);
  $('#gameLevel').textContent = LEVELS[g.n];
  $('#numbersBtn').setAttribute('aria-pressed', String(g.numbers));
  board.setNumbers(g.numbers);
  updateHintButton();
  updateHud();
  updateProgress();
}

async function startNew(n, picture) {
  await closeAllDialogs();
  const token = ++state.loadToken;
  const tiles = shuffleTiles(n);
  const g = newGameState(n, picture, tiles);
  state.game = g;
  store.clearGame();

  state.settings.size = n;
  state.settings.category = categoryOf(picture);
  if (picture.kind !== 'upload') state.settings.picture = picture;
  saveSettings();

  // Show the finished picture first, then shuffle it in front of the player.
  const intro = new Puzzle(n);
  board.setup(intro, null);
  board.setSolved(true);
  board.setLoading(true);
  setGameChrome(g);
  $('#targetImg').style.removeProperty('--img');
  enterGameScreen();

  const { picture: pic, image } = await resolvePicture(picture);
  if (token !== state.loadToken) return;
  g.picture = pic;
  g.image = image;
  board.setPicture(image);
  board.setLoading(false);
  $('#targetImg').style.setProperty('--img', `url("${image.url}")`);
  if (pic.kind === 'upload') store.saveUpload(pic);

  await wait(700);
  if (token !== state.loadToken) return;
  board.setSolved(false);
  board.el.style.setProperty('--slide', '480ms');
  board.puzzle = g.puzzle;
  board.sync();
  sound.play('shuffle');
  await wait(500);
  if (token !== state.loadToken) return;
  board.el.style.removeProperty('--slide');
  g.ready = true;
  persist();
  announce(`New ${sizeLabel(n)} puzzle. ${g.puzzle.correctCount()} of ${n * n - 1} tiles in place. Par is ${g.par} moves.`);
}

async function restore(saved) {
  await closeAllDialogs();
  const token = ++state.loadToken;
  let picture = saved.picture;
  if (picture && picture.kind === 'upload') {
    const data = state.upload && state.upload.id === picture.id ? state.upload.data : store.loadUpload(picture.id);
    picture = data ? { ...picture, data } : { kind: 'art', id: 'bauhaus', title: 'Bauhaus' };
    if (data) state.upload = picture;
  }
  const g = newGameState(saved.n, picture, saved.tiles, {
    moves: saved.moves,
    elapsed: saved.elapsed,
    hints: saved.hints || 0,
    par: saved.par || computePar(saved.tiles, saved.n),
    numbers: !!saved.numbers,
  });
  state.game = g;
  board.setup(g.puzzle, null);
  board.setLoading(true);
  setGameChrome(g);
  enterGameScreen();
  const { picture: pic, image } = await resolvePicture(picture);
  if (token !== state.loadToken) return;
  g.picture = pic;
  g.image = image;
  board.setPicture(image);
  board.setLoading(false);
  $('#targetImg').style.setProperty('--img', `url("${image.url}")`);
  g.ready = true;
  announce(`Resumed ${sizeLabel(g.n)}. ${g.moves} moves so far.`);
}

function canPlay() {
  const g = state.game;
  return !!g && state.screen === 'game' && g.ready && !g.solved && !g.paused && !anyDialogOpen();
}

// ---------- timer ----------

let timerId = 0;

function currentElapsed(g) {
  return g.elapsed + (g.running ? performance.now() - g.resumedAt : 0);
}

function startTimer() {
  const g = state.game;
  if (!g || g.running) return;
  g.running = true;
  g.resumedAt = performance.now();
  clearInterval(timerId);
  timerId = setInterval(renderTime, 250);
}

function pauseTimer() {
  const g = state.game;
  clearInterval(timerId);
  if (!g || !g.running) return;
  g.elapsed = currentElapsed(g);
  g.running = false;
  renderTime();
}

let lastTimeText = '';
function renderTime() {
  const g = state.game;
  if (!g) return;
  const text = fmtTime(currentElapsed(g));
  if (text !== lastTimeText) {
    $('#hudTime').textContent = text;
    lastTimeText = text;
  }
}

// ---------- moves ----------

function commit(cell) {
  if (!canPlay()) return;
  const g = state.game;
  const moved = g.puzzle.slide(cell);
  if (!moved.length) return;
  if (!g.running) startTimer();
  g.moves += moved.length;
  board.clearHint();
  board.sync();
  sound.play('move', { count: moved.length });
  if (state.settings.haptics) vibrate(moved.length > 1 ? [6, 20, 6] : 8);

  const total = g.n * g.n - 1;
  const homed = moved.filter((m) => m.to === m.value - 1);
  if (homed.length) {
    homed.forEach((m) => board.flashHome(m.value));
    setTimeout(() => sound.play('home', { progress: g.puzzle.correctCount() / total }), 70);
  }
  updateHud();
  updateProgress();

  if (g.puzzle.isSolved()) {
    win();
    return;
  }
  const label = moved.length > 1 ? `${moved.length} tiles` : `Tile ${moved[0].value}`;
  announce(`${label} moved. ${g.puzzle.correctCount()} of ${total} in place.`);
  schedulePersist();
}

function blocked(cell) {
  if (!canPlay()) return;
  board.blocked(cell);
  sound.play('block');
  if (state.settings.haptics) vibrate(16);
}

function moveDirection(dir) {
  if (!canPlay()) return;
  const cell = state.game.puzzle.cellForDirection(dir);
  if (cell >= 0) commit(cell);
  else sound.play('block');
}

function updateHud() {
  const g = state.game;
  if (!g) return;
  $('#hudMoves').textContent = g.moves;
  $('#hudPar').textContent = g.par;
  $('#hudParItem').classList.toggle('is-over', g.moves > g.par);
  lastTimeText = '';
  renderTime();
}

function updateProgress() {
  const g = state.game;
  if (!g) return;
  const total = g.n * g.n - 1;
  const done = g.puzzle.correctCount();
  $('#progressFill').style.width = `${(done / total) * 100}%`;
  $('#progressText').textContent = `${done} of ${total} in place`;
}

function updateHintButton() {
  const g = state.game;
  const label = $('#hintBtn span');
  label.textContent = g && g.hints ? `Hint · ${g.hints}` : 'Hint';
}

function hint() {
  if (!canPlay()) return;
  const g = state.game;
  const cell = nextMove(g.puzzle.tiles, g.n);
  if (cell < 0) return;
  g.hints += 1;
  board.showHint(cell);
  sound.play('hint');
  updateHintButton();
  const value = g.puzzle.tiles[cell];
  announce(`Hint: slide tile ${value} ${g.puzzle.directionOf(cell)}.`);
  schedulePersist();
}

function toggleNumbers() {
  const g = state.game;
  if (!g || g.solved) return;
  g.numbers = !g.numbers;
  board.setNumbers(g.numbers);
  $('#numbersBtn').setAttribute('aria-pressed', String(g.numbers));
  sound.play('tap');
  schedulePersist();
}

function setPeek(on) {
  const g = state.game;
  if (!g || !g.image || g.solved) return;
  board.setPeek(on);
  $('#peekBtn').setAttribute('aria-pressed', String(on));
}

// ---------- pause ----------

function pause() {
  const g = state.game;
  if (!g || g.solved || !g.ready || g.paused) return;
  pauseTimer();
  g.paused = true;
  setPeek(false);
  $('#pauseMeta').textContent = `${sizeLabel(g.n)} ${LEVELS[g.n]} · ${fmtTime(g.elapsed)} · ${g.moves} moves`;
  updateSoundToggle();
  openDialog(el.pause);
  persist();
}

async function resume() {
  const g = state.game;
  await closeDialog(el.pause);
  if (g) g.paused = false;
  // The clock picks up again on the next move.
  $('#board').focus({ preventScroll: true });
}

function updateSoundToggle() {
  const b = $('#pauseSound');
  const on = state.settings.sound;
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
  b.querySelector('use').setAttribute('href', on ? '#i-sound' : '#i-mute');
}

// ---------- win ----------

function win() {
  const g = state.game;
  g.solved = true;
  pauseTimer();
  const time = g.elapsed;
  const stars = computeStars(g);
  const rec = store.recordWin(state.stats, { size: g.n, time, moves: g.moves, stars });
  store.clearGame();
  board.clearHint();
  board.setPeek(false);
  board.setSolved(true);
  if (state.settings.haptics) vibrate([20, 60, 30, 60, 50]);
  setTimeout(() => sound.play('win'), 220);
  const theme = getTheme(state.settings.theme);
  setTimeout(() => confetti.burst(board.el.getBoundingClientRect(), theme.confetti), 520);
  announce(`Solved in ${g.moves} moves and ${fmtTime(time)}. ${stars} of 3 stars.`);
  setTimeout(() => showWin(g, stars, rec), reducedMotion() ? 400 : 1700);
}

function showWin(g, stars, rec) {
  if (state.game !== g || state.screen !== 'game') return;
  const titles = { 3: 'Flawless.', 2: 'Nicely done.', 1: 'Solved.' };
  $('#winEyebrow').textContent = `${sizeLabel(g.n)} · ${LEVELS[g.n]}`;
  $('#winTitle').textContent = titles[stars];
  const starEls = document.querySelectorAll('#winStars .star');
  starEls.forEach((s, i) => s.classList.toggle('is-on', i < stars));
  $('#winStars').setAttribute('aria-label', `${stars} of 3 stars`);
  $('#winTime').textContent = fmtTime(g.elapsed);
  $('#winMoves').textContent = g.moves;
  $('#winPar').textContent = g.par;
  const note = $('#winNote');
  note.replaceChildren();
  const badge = (text, quiet) => {
    const b = document.createElement('span');
    b.className = quiet ? 'badge is-quiet' : 'badge';
    b.textContent = text;
    note.append(b);
  };
  if (rec.firstSolve) badge(`First ${sizeLabel(g.n)} solved`);
  if (rec.newBestTime) badge('New best time');
  if (rec.newBestMoves) badge('Fewest moves yet');
  if (g.moves <= g.par) badge(`Under par by ${g.par - g.moves}`, true);
  if (g.hints) badge(`${g.hints} hint${g.hints > 1 ? 's' : ''} used`, true);
  openDialog(el.win);
}

// ---------- records & settings ----------

function openRecords() {
  const { stats } = state;
  let total = 0;
  let perfect = 0;
  const rows = store.SIZES.map((n) => {
    const s = stats.sizes[n];
    total += s.solved;
    perfect += s.perfect;
    const dash = '<span class="muted">–</span>';
    return `<tr>
      <td class="grid-cell"><strong>${sizeLabel(n)}</strong><span>${LEVELS[n]}</span></td>
      <td class="num">${s.solved || dash}</td>
      <td class="num">${s.bestTime !== null ? fmtTime(s.bestTime) : dash}</td>
      <td class="num">${s.bestMoves !== null ? s.bestMoves : dash}</td>
    </tr>`;
  });
  $('#recRows').innerHTML = rows.join('');
  $('#recTotal').textContent = total;
  $('#recStreak').textContent = store.liveStreak(stats);
  $('#recPerfect').textContent = perfect;
  openDialog(el.records);
}

function openSettings() {
  $('#setSound').checked = state.settings.sound;
  $('#setHaptics').checked = state.settings.haptics;
  $('#setNumbers').checked = state.settings.numbers;
  $('#hapticsRow').hidden = !canVibrate();
  openDialog(el.settings);
}

function bindSettings() {
  $('#setSound').addEventListener('change', (e) => {
    state.settings.sound = e.target.checked;
    sound.setEnabled(e.target.checked);
    saveSettings();
    sound.unlock();
    sound.play('tap');
  });
  $('#setHaptics').addEventListener('change', (e) => {
    state.settings.haptics = e.target.checked;
    saveSettings();
    if (e.target.checked) vibrate(12);
  });
  $('#setNumbers').addEventListener('change', (e) => {
    state.settings.numbers = e.target.checked;
    saveSettings();
  });
}

async function resetRecords() {
  const ok = await ask({
    title: 'Reset all records?',
    text: 'Best times, fewest moves and your streak will be cleared. This cannot be undone.',
    yes: 'Reset',
    no: 'Keep them',
  });
  if (!ok) return;
  state.stats = store.resetStats();
  toast('Records cleared.');
}

// ---------- saving ----------

let persistTimer = 0;

function schedulePersist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persist, 400);
}

function persist() {
  clearTimeout(persistTimer);
  const g = state.game;
  if (!g || g.solved || !g.ready) return;
  const p = g.picture;
  const picture = p.kind === 'upload' ? { kind: 'upload', id: p.id, title: p.title } : p;
  store.saveGame({
    v: 2,
    n: g.n,
    tiles: g.puzzle.tiles,
    moves: g.moves,
    elapsed: currentElapsed(g),
    hints: g.hints,
    par: g.par,
    numbers: g.numbers,
    picture,
    savedAt: Date.now(),
  });
}

// ---------- layout ----------

function sizeBoard() {
  const r = el.stage.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const margin = 14;
  const size = Math.floor(Math.min(r.width - margin * 2, r.height - margin * 2, 760));
  board.setSize(Math.max(150, size));
}

// ---------- actions & input ----------

const actions = {
  play,
  new: async () => {
    if (el.pause.open) {
      await closeDialog(el.pause);
      if (state.game) state.game.paused = false;
    }
    if (el.win.open) await closeDialog(el.win);
    openSetup();
  },
  records: openRecords,
  settings: openSettings,
  home: goHome,
  pause,
  resume,
  restart: async () => {
    const g = state.game;
    if (!g) return;
    startNew(g.n, g.picture);
  },
  replay: () => state.game && startNew(state.game.n, state.game.picture),
  next: () => state.game && startNew(state.game.n, nextPicture(state.game.picture)),
  numbers: toggleNumbers,
  hint,
  surprise,
  start: startFromSetup,
  upload: () => $('#uploadInput').click(),
  'reset-records': resetRecords,
  'toggle-sound': () => {
    state.settings.sound = !state.settings.sound;
    sound.setEnabled(state.settings.sound);
    saveSettings();
    updateSoundToggle();
    sound.play('tap');
  },
};

function bindInput() {
  document.addEventListener(
    'pointerdown',
    () => {
      sound.unlock();
    },
    { capture: true },
  );

  document.addEventListener('click', (e) => {
    const closer = e.target.closest('[data-close]');
    if (closer) {
      dismiss(closer.closest('dialog'));
      return;
    }
    const conf = e.target.closest('[data-confirm]');
    if (conf) {
      answerConfirm(conf.dataset.confirm === 'yes');
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    sound.unlock();
    const fn = actions[btn.dataset.action];
    if (fn) fn(btn, e);
  });

  // Hold to peek (Peek button and the target thumbnail).
  document.querySelectorAll('[data-hold="peek"]').forEach((b) => {
    const off = () => setPeek(false);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      setPeek(true);
    });
    b.addEventListener('pointerup', off);
    b.addEventListener('pointerleave', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
    // Keyboard and switch users: a click without a pointer peeks for a moment.
    b.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      setPeek(true);
      setTimeout(off, 1600);
    });
  });

  for (const d of document.querySelectorAll('dialog')) {
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      dismiss(d);
    });
    d.addEventListener('click', (e) => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      if (!inside) dismiss(d);
    });
  }

  const DIRS = {
    ArrowUp: 'up',
    ArrowDown: 'down',
    ArrowLeft: 'left',
    ArrowRight: 'right',
    w: 'up',
    s: 'down',
    a: 'left',
    d: 'right',
  };

  document.addEventListener('keydown', (e) => {
    if (state.screen !== 'game' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (anyDialogOpen()) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (DIRS[key]) {
      e.preventDefault();
      sound.unlock();
      moveDirection(DIRS[key]);
    } else if (key === 'Shift') {
      setPeek(true);
    } else if (key === 'h') {
      hint();
    } else if (key === 'n') {
      toggleNumbers();
    } else if (key === 'Escape' || key === 'p') {
      e.preventDefault();
      pause();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') setPeek(false);
  });

  window.addEventListener('blur', () => setPeek(false));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      attract.stop();
      const g = state.game;
      if (g && g.running && state.screen === 'game') pause();
      else persist();
    } else if (state.screen === 'home') {
      attract.start();
    }
  });

  window.addEventListener('pagehide', persist);

  window.addEventListener('popstate', () => {
    if (state.screen === 'game') leaveGame();
  });

  new ResizeObserver(sizeBoard).observe(el.stage);
}

// ---------- boot ----------

function init() {
  board = new Board($('#board'), {
    onCommit: commit,
    onBlocked: blocked,
    onSwipe: moveDirection,
    canInteract: canPlay,
  });
  attract = new Attract($('#demoBoard'));

  sound.setEnabled(state.settings.sound);
  buildThemePickers();
  setTheme(state.settings.theme, { quiet: true });
  bindSetup();
  bindSettings();
  bindInput();

  history.replaceState({ screen: 'home' }, '');
  showScreen('home');

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

init();
