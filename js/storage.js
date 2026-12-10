// Settings, records and the game in progress, kept in localStorage.

const KEYS = {
  settings: 'shuffle.settings.v2',
  stats: 'shuffle.stats.v2',
  save: 'shuffle.save.v2',
  upload: 'shuffle.upload.v2',
  legacy: 'puzzleBestScores',
};

export const SIZES = [3, 4, 5, 6];

const DEFAULT_SETTINGS = {
  theme: 'midnight',
  sound: true,
  haptics: true,
  numbers: false,
  size: 4,
  category: 'nature',
  picture: null,
};

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadSettings() {
  const s = { ...DEFAULT_SETTINGS, ...read(KEYS.settings, {}) };
  if (!SIZES.includes(s.size)) s.size = DEFAULT_SETTINGS.size;
  return s;
}

export function saveSettings(settings) {
  write(KEYS.settings, settings);
}

function emptySize() {
  return { solved: 0, bestTime: null, bestMoves: null, perfect: 0 };
}

function emptyStats() {
  const sizes = {};
  for (const n of SIZES) sizes[n] = emptySize();
  return { sizes, streak: { count: 0, last: null } };
}

// Carry over best scores from the previous version of the game.
function migrateLegacy(stats) {
  const old = read(KEYS.legacy, null);
  if (!old) return stats;
  for (const n of SIZES) {
    const rec = old[`best_${n}x${n}`];
    if (rec && Number.isFinite(rec.moves)) {
      const s = stats.sizes[n];
      s.solved = Math.max(s.solved, 1);
      s.bestMoves = rec.moves;
      if (Number.isFinite(rec.time)) s.bestTime = rec.time * 1000;
    }
  }
  return stats;
}

export function loadStats() {
  let stats = read(KEYS.stats, null);
  if (!stats) {
    stats = migrateLegacy(emptyStats());
    write(KEYS.stats, stats);
  }
  const base = emptyStats();
  for (const n of SIZES) base.sizes[n] = { ...base.sizes[n], ...(stats.sizes?.[n] || {}) };
  base.streak = { ...base.streak, ...(stats.streak || {}) };
  return base;
}

export function resetStats() {
  const stats = emptyStats();
  write(KEYS.stats, stats);
  try {
    localStorage.removeItem(KEYS.legacy);
  } catch {}
  return stats;
}

function dayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function daysBetween(a, b) {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round((Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / 86400000);
}

// Record a solve. Returns which records it broke.
export function recordWin(stats, { size, time, moves, stars }) {
  const s = stats.sizes[size];
  const firstSolve = s.solved === 0;
  const newBestTime = s.bestTime === null || time < s.bestTime;
  const newBestMoves = s.bestMoves === null || moves < s.bestMoves;
  s.solved += 1;
  if (newBestTime) s.bestTime = time;
  if (newBestMoves) s.bestMoves = moves;
  if (stars === 3) s.perfect += 1;

  const today = dayKey();
  const { last } = stats.streak;
  if (last !== today) {
    stats.streak.count = last && daysBetween(last, today) === 1 ? stats.streak.count + 1 : 1;
    stats.streak.last = today;
  }
  write(KEYS.stats, stats);
  return {
    firstSolve,
    newBestTime: newBestTime && !firstSolve,
    newBestMoves: newBestMoves && !firstSolve,
  };
}

// A streak only counts if the last solve was today or yesterday.
export function liveStreak(stats) {
  const { last, count } = stats.streak;
  if (!last) return 0;
  return daysBetween(last, dayKey()) <= 1 ? count : 0;
}

export function loadGame() {
  const g = read(KEYS.save, null);
  if (!g || !SIZES.includes(g.n) || !Array.isArray(g.tiles) || g.tiles.length !== g.n * g.n) return null;
  return g;
}

export function saveGame(game) {
  return write(KEYS.save, game);
}

// An uploaded photo is stored once, apart from the game, so saving a move stays cheap.
export function saveUpload(picture) {
  return write(KEYS.upload, { id: picture.id, data: picture.data });
}

export function loadUpload(id) {
  const u = read(KEYS.upload, null);
  return u && u.id === id ? u.data : null;
}

export function clearGame() {
  try {
    localStorage.removeItem(KEYS.save);
  } catch {}
}
