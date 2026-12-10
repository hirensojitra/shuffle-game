// Puzzle model. Pure logic, no DOM, so it can run in tests and in a worker.
//
// A board is a flat array of length n*n. Cell index i = row * n + col.
// Tile value v (1..n*n-1) belongs at cell v-1. 0 is the gap, home at the last cell.

export const DIRS = {
  up: [-1, 0],
  down: [1, 0],
  left: [0, -1],
  right: [0, 1],
};

export function solvedTiles(n) {
  const t = new Array(n * n);
  for (let i = 0; i < n * n - 1; i++) t[i] = i + 1;
  t[n * n - 1] = 0;
  return t;
}

export function isSolved(tiles) {
  const last = tiles.length - 1;
  for (let i = 0; i < last; i++) if (tiles[i] !== i + 1) return false;
  return tiles[last] === 0;
}

export function correctCount(tiles) {
  let c = 0;
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== 0 && tiles[i] === i + 1) c++;
  return c;
}

function inversions(tiles) {
  const vals = tiles.filter((v) => v !== 0);
  let inv = 0;
  for (let i = 0; i < vals.length; i++) {
    for (let j = i + 1; j < vals.length; j++) if (vals[i] > vals[j]) inv++;
  }
  return inv;
}

// Standard parity rule for the (n*n - 1)-puzzle with the gap's home in the last cell.
export function isSolvable(tiles, n) {
  const inv = inversions(tiles);
  if (n % 2 === 1) return inv % 2 === 0;
  const gapRowFromBottom = n - Math.floor(tiles.indexOf(0) / n);
  return (inv + gapRowFromBottom) % 2 === 1;
}

export function neighbours(cell, n) {
  const r = Math.floor(cell / n);
  const c = cell % n;
  const out = [];
  if (r > 0) out.push(cell - n);
  if (r < n - 1) out.push(cell + n);
  if (c > 0) out.push(cell - 1);
  if (c < n - 1) out.push(cell + 1);
  return out;
}

// A well mixed, always solvable board that never starts close to solved.
export function shuffleTiles(n, rng = Math.random) {
  const size = n * n;
  const maxCorrect = Math.max(1, Math.floor(size * 0.2));
  for (;;) {
    const vals = [];
    for (let v = 1; v < size; v++) vals.push(v);
    for (let i = vals.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [vals[i], vals[j]] = [vals[j], vals[i]];
    }
    // With the gap at home, a board is solvable exactly when the permutation is even.
    if (inversions(vals) % 2 === 1) [vals[0], vals[1]] = [vals[1], vals[0]];
    const tiles = [...vals, 0];

    // Walk the gap away from its corner. Legal moves keep the board solvable.
    let gap = size - 1;
    let prev = -1;
    const steps = n * 3 + Math.floor(rng() * n * 2);
    for (let s = 0; s < steps; s++) {
      const options = neighbours(gap, n).filter((c) => c !== prev);
      const next = options[Math.floor(rng() * options.length)];
      tiles[gap] = tiles[next];
      tiles[next] = 0;
      prev = gap;
      gap = next;
    }

    if (!isSolved(tiles) && correctCount(tiles) <= maxCorrect) return tiles;
  }
}

export class Puzzle {
  constructor(n, tiles = solvedTiles(n)) {
    this.n = n;
    this.tiles = tiles.slice();
    this.gap = this.tiles.indexOf(0);
  }

  rowCol(cell) {
    return [Math.floor(cell / this.n), cell % this.n];
  }

  cellOf(value) {
    return this.tiles.indexOf(value);
  }

  // True when the tile shares a row or column with the gap.
  canSlide(cell) {
    if (cell === this.gap || cell < 0 || cell >= this.tiles.length) return false;
    const [r, c] = this.rowCol(cell);
    const [gr, gc] = this.rowCol(this.gap);
    return r === gr || c === gc;
  }

  // Cells that shift when `cell` is pushed toward the gap, nearest the gap first.
  lineFrom(cell) {
    if (!this.canSlide(cell)) return [];
    const [r, c] = this.rowCol(cell);
    const [gr, gc] = this.rowCol(this.gap);
    const dr = Math.sign(r - gr);
    const dc = Math.sign(c - gc);
    const out = [];
    let rr = gr + dr;
    let cc = gc + dc;
    for (;;) {
      out.push(rr * this.n + cc);
      if (rr === r && cc === c) break;
      rr += dr;
      cc += dc;
    }
    return out;
  }

  // Direction the tile at `cell` travels when it slides (toward the gap).
  directionOf(cell) {
    const [r, c] = this.rowCol(cell);
    const [gr, gc] = this.rowCol(this.gap);
    if (r === gr) return gc < c ? 'left' : 'right';
    return gr < r ? 'up' : 'down';
  }

  // Slide the tile at `cell` (and any tiles between it and the gap).
  // Returns [{ value, from, to }] for each tile moved, empty if illegal.
  slide(cell) {
    const line = this.lineFrom(cell);
    const moved = [];
    for (const from of line) {
      const value = this.tiles[from];
      const to = this.gap;
      this.tiles[to] = value;
      this.tiles[from] = 0;
      this.gap = from;
      moved.push({ value, from, to });
    }
    return moved;
  }

  // Move the tile that would travel in `dir` into the gap (arrow-key semantics).
  cellForDirection(dir) {
    const d = DIRS[dir];
    if (!d) return -1;
    const [gr, gc] = this.rowCol(this.gap);
    const r = gr - d[0];
    const c = gc - d[1];
    if (r < 0 || r >= this.n || c < 0 || c >= this.n) return -1;
    return r * this.n + c;
  }

  isSolved() {
    return isSolved(this.tiles);
  }

  correctCount() {
    return correctCount(this.tiles);
  }
}
