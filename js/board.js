// The board: renders tiles, animates them, and turns taps, drags and swipes
// into moves. Tiles are positioned with transforms so every move animates,
// and a tile follows the finger while dragged.

import { Puzzle, neighbours } from './engine.js';

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6.5l5.5 5.5-5.5 5.5"/></svg>';

// Background size/position (in % of a tile) that shows the tile's slice of a
// picture cropped to its centre square, whatever the picture's aspect ratio.
export function sliceStyle(row, col, n, w, h) {
  const ratio = w / h;
  let bw;
  let bh;
  let ox = 0;
  let oy = 0;
  if (ratio >= 1) {
    bh = n;
    bw = n * ratio;
    ox = (bw - n) / 2;
  } else {
    bw = n;
    bh = n / ratio;
    oy = (bh - n) / 2;
  }
  return {
    size: `${bw * 100}% ${bh * 100}%`,
    position: `${((ox + col) / (bw - 1)) * 100}% ${((oy + row) / (bh - 1)) * 100}%`,
  };
}

export class Board {
  constructor(el, opts = {}) {
    this.el = el;
    this.interactive = opts.interactive !== false;
    this.onCommit = opts.onCommit || (() => {});
    this.onBlocked = opts.onBlocked || (() => {});
    this.onSwipe = opts.onSwipe || (() => {});
    this.canInteract = opts.canInteract || (() => true);
    this.puzzle = null;
    this.picture = null;
    this.tileEls = [];
    this.drag = null;
    this.hintTimer = 0;

    el.classList.add('board');
    if (this.interactive) el.classList.add('is-interactive');
    this.inner = document.createElement('div');
    this.inner.className = 'board-inner';
    el.append(this.inner);

    if (this.interactive) {
      el.addEventListener('pointerdown', (e) => this.down(e));
      el.addEventListener('pointermove', (e) => this.move(e));
      el.addEventListener('pointerup', (e) => this.up(e));
      el.addEventListener('pointercancel', (e) => this.cancel(e));
      el.addEventListener('lostpointercapture', (e) => this.cancel(e));
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
  }

  setup(puzzle, picture) {
    this.puzzle = puzzle;
    const n = puzzle.n;
    this.el.style.setProperty('--n', n);
    this.inner.replaceChildren();
    this.tileEls = [];
    this.clearHint();
    this.el.classList.remove('is-solved', 'is-peeking');

    const frag = document.createDocumentFragment();
    for (let i = 0; i < n * n; i++) {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.style.setProperty('--r', Math.floor(i / n));
      slot.style.setProperty('--c', i % n);
      frag.append(slot);
    }
    // Tiles 1..n*n-1 plus the last piece, which only appears once solved.
    for (let v = 1; v <= n * n; v++) {
      const tile = document.createElement('div');
      tile.className = v === n * n ? 'tile is-last' : 'tile';
      tile.dataset.value = v;
      const num = document.createElement('span');
      num.className = 'tile-num';
      num.textContent = v;
      tile.append(num);
      this.tileEls[v] = tile;
      frag.append(tile);
    }
    const peek = document.createElement('div');
    peek.className = 'peek';
    const shine = document.createElement('div');
    shine.className = 'board-shine';
    frag.append(peek, shine);
    this.inner.append(frag);

    const last = this.tileEls[n * n];
    last.style.setProperty('--r', n - 1);
    last.style.setProperty('--c', n - 1);

    this.setPicture(picture);
    this.jump();
  }

  setPicture(picture) {
    this.picture = picture;
    if (!picture || !this.puzzle) {
      this.inner.style.removeProperty('--img');
      return;
    }
    const n = this.puzzle.n;
    this.inner.style.setProperty('--img', `url("${picture.url}")`);
    for (let v = 1; v <= n * n; v++) {
      const g = v - 1;
      const s = sliceStyle(Math.floor(g / n), g % n, n, picture.w, picture.h);
      const el = this.tileEls[v];
      el.style.backgroundSize = s.size;
      el.style.backgroundPosition = s.position;
    }
  }

  setSize(px) {
    this.el.style.setProperty('--size', `${px}px`);
  }

  // Place tiles without animating (new board, resume, resize).
  jump() {
    this.el.classList.add('no-anim');
    this.sync();
    void this.el.offsetWidth;
    this.el.classList.remove('no-anim');
  }

  sync() {
    const { n, tiles } = this.puzzle;
    for (let i = 0; i < tiles.length; i++) {
      const v = tiles[i];
      if (!v) continue;
      const el = this.tileEls[v];
      el.style.setProperty('--r', Math.floor(i / n));
      el.style.setProperty('--c', i % n);
      el.classList.toggle('can-move', this.puzzle.canSlide(i));
    }
  }

  // ---- input ----

  down(e) {
    if (this.drag || (e.button !== undefined && e.button > 0) || !this.canInteract()) return;
    const tileEl = e.target.closest('.tile');
    const value = tileEl ? Number(tileEl.dataset.value) : 0;
    const cell = value && value < this.tileEls.length - 1 ? this.puzzle.cellOf(value) : -1;
    e.preventDefault();
    this.el.focus({ preventScroll: true });
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {}
    const line = cell >= 0 ? this.puzzle.lineFrom(cell) : [];
    const d = {
      id: e.pointerId,
      cell,
      line,
      els: line.map((c) => this.tileEls[this.puzzle.tiles[c]]),
      x0: e.clientX,
      y0: e.clientY,
      moved: false,
      offset: 0,
      samples: [{ t: e.timeStamp, x: e.clientX, y: e.clientY }],
    };
    if (line.length) {
      const dir = this.puzzle.directionOf(cell);
      d.axis = dir === 'left' || dir === 'right' ? 'x' : 'y';
      d.sign = dir === 'right' || dir === 'down' ? 1 : -1;
      const rect = tileEl.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(this.inner).getPropertyValue('--gap')) || 0;
      d.step = (d.axis === 'x' ? rect.width : rect.height) + gap;
    }
    this.drag = d;
  }

  move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    d.samples.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    if (d.samples.length > 6) d.samples.shift();
    if (!d.moved && Math.hypot(dx, dy) > 6) {
      d.moved = true;
      d.els.forEach((el) => el.classList.add('is-dragging'));
    }
    if (d.moved && d.line.length) {
      const along = (d.axis === 'x' ? dx : dy) * d.sign;
      d.offset = Math.max(0, Math.min(d.step, along));
      const prop = d.axis === 'x' ? '--dx' : '--dy';
      const px = `${d.offset * d.sign}px`;
      d.els.forEach((el) => el.style.setProperty(prop, px));
    }
  }

  release(d) {
    d.els.forEach((el) => {
      el.classList.remove('is-dragging');
      el.style.removeProperty('--dx');
      el.style.removeProperty('--dy');
    });
  }

  swipeDir(dx, dy) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return null;
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'down' : 'up';
  }

  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    this.release(d);

    if (!d.moved) {
      if (d.line.length) this.onCommit(d.cell);
      else if (d.cell >= 0) this.onBlocked(d.cell);
      return;
    }
    if (d.line.length) {
      const first = d.samples[0];
      const last = d.samples[d.samples.length - 1];
      const dt = Math.max(1, last.t - first.t);
      const v = (((d.axis === 'x' ? last.x - first.x : last.y - first.y) * d.sign) / dt) || 0;
      if (d.offset > d.step * 0.35 || (v > 0.35 && d.offset > 4)) {
        this.onCommit(d.cell);
        return;
      }
      if (d.offset > 4) return; // dragged a little, let it settle back
    }
    const dir = this.swipeDir(dx, dy);
    if (dir) this.onSwipe(dir);
  }

  cancel(e) {
    const d = this.drag;
    if (!d || (e.pointerId !== undefined && e.pointerId !== d.id)) return;
    this.drag = null;
    this.release(d);
  }

  // ---- feedback ----

  restartClass(el, cls, ms) {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    clearTimeout(el[`_${cls}`]);
    el[`_${cls}`] = setTimeout(() => el.classList.remove(cls), ms);
  }

  blocked(cell) {
    const v = this.puzzle.tiles[cell];
    if (v) this.restartClass(this.tileEls[v], 'is-blocked', 300);
  }

  flashHome(value) {
    this.restartClass(this.tileEls[value], 'is-home', 680);
  }

  showHint(cell) {
    this.clearHint();
    const v = this.puzzle.tiles[cell];
    if (!v) return;
    const el = this.tileEls[v];
    const arrow = document.createElement('span');
    arrow.className = 'hint-arrow';
    arrow.dataset.dir = this.puzzle.directionOf(cell);
    arrow.innerHTML = `<span>${ARROW}</span>`;
    el.append(arrow);
    el.classList.add('is-hint');
    this.hint = { el, arrow };
    this.hintTimer = setTimeout(() => this.clearHint(), 5000);
  }

  clearHint() {
    clearTimeout(this.hintTimer);
    if (!this.hint) return;
    this.hint.el.classList.remove('is-hint');
    this.hint.arrow.remove();
    this.hint = null;
  }

  setNumbers(on) {
    this.el.classList.toggle('show-numbers', on);
  }

  setPeek(on) {
    this.el.classList.toggle('is-peeking', on);
  }

  setSolved(on) {
    this.el.classList.toggle('is-solved', on);
  }

  setLoading(on) {
    this.el.classList.toggle('is-loading', on);
  }
}

// The home screen's attract mode: a small board that scrambles and solves itself.
export class Attract {
  constructor(el) {
    this.el = el;
    this.board = new Board(el, { interactive: false });
    this.puzzle = new Puzzle(3);
    this.timer = 0;
    this.running = false;
    this.trail = [];
  }

  setPicture(picture) {
    this.board.setup(this.puzzle, picture);
    if (!this.trail.length) this.scramble(true);
  }

  // Random walk of the gap; remember the path so we can walk it back.
  scramble(instant) {
    const p = this.puzzle;
    this.trail = [p.gap];
    let prev = -1;
    for (let i = 0; i < 20; i++) {
      const options = neighbours(p.gap, 3).filter((c) => c !== prev);
      const next = options[Math.floor(Math.random() * options.length)];
      prev = p.gap;
      p.slide(next);
      this.trail.push(p.gap);
    }
    this.board.setSolved(false);
    if (instant) this.board.jump();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.el.style.setProperty('--slide', '260ms');
    this.schedule(700);
  }

  stop() {
    this.running = false;
    clearTimeout(this.timer);
  }

  schedule(ms) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.step(), ms);
  }

  step() {
    if (!this.running) return;
    const p = this.puzzle;
    if (this.trail.length > 1) {
      this.trail.pop();
      p.slide(this.trail[this.trail.length - 1]);
      this.board.sync();
      this.schedule(this.trail.length > 1 ? 340 : 400);
      return;
    }
    if (!this.board.el.classList.contains('is-solved')) {
      this.board.setSolved(true);
      this.schedule(2600);
      return;
    }
    // Shuffle back quickly, then solve again.
    this.board.setSolved(false);
    this.el.style.setProperty('--slide', '70ms');
    const walk = () => {
      this.scramble(false);
      this.board.sync();
    };
    setTimeout(walk, 450);
    setTimeout(() => {
      this.el.style.setProperty('--slide', '260ms');
      this.schedule(500);
    }, 900);
  }
}
