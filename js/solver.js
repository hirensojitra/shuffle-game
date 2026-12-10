// Solver for hints and par.
//
// 3x3: IDA* with Manhattan distance + linear conflict, which is optimal.
// 4x4 and up: the strategy people are taught. Solve the top row, then the left
// column, shrink the puzzle, repeat until 3x3, finish optimally. Each placement
// is an exact breadth-first search over only the tiles that matter, so hints
// follow a path a person can recognise and never wander.
//
// A solution is a list of cell indices: the tile to tap at each step.

import { neighbours, isSolved } from './engine.js';

const FOUND = -1;

function neighbourTable(n) {
  const t = [];
  for (let i = 0; i < n * n; i++) t.push(neighbours(i, n));
  return t;
}

// Length of the longest increasing subsequence (inputs here are at most 3 long).
function lis(arr) {
  const best = new Array(arr.length).fill(1);
  let max = arr.length ? 1 : 0;
  for (let i = 1; i < arr.length; i++) {
    for (let j = 0; j < i; j++) if (arr[j] < arr[i] && best[j] + 1 > best[i]) best[i] = best[j] + 1;
    if (best[i] > max) max = best[i];
  }
  return max;
}

function heuristic3(b) {
  let h = 0;
  for (let i = 0; i < 9; i++) {
    const v = b[i];
    if (!v) continue;
    const g = v - 1;
    h += Math.abs(((i / 3) | 0) - ((g / 3) | 0)) + Math.abs((i % 3) - (g % 3));
  }
  // Linear conflict: tiles in their goal line but in the wrong order.
  for (let line = 0; line < 3; line++) {
    const row = [];
    const col = [];
    for (let k = 0; k < 3; k++) {
      const vr = b[line * 3 + k];
      if (vr && (((vr - 1) / 3) | 0) === line) row.push((vr - 1) % 3);
      const vc = b[k * 3 + line];
      if (vc && (vc - 1) % 3 === line) col.push(((vc - 1) / 3) | 0);
    }
    h += (row.length - lis(row)) * 2 + (col.length - lis(col)) * 2;
  }
  return h;
}

const NB3 = neighbourTable(3);

export function solve3(tiles) {
  const b = tiles.slice();
  if (isSolved(b)) return [];
  let gap = b.indexOf(0);
  const path = [];

  function search(g, bound, prevGap) {
    const h = heuristic3(b);
    const f = g + h;
    if (f > bound) return f;
    if (h === 0) return FOUND;
    let min = Infinity;
    for (const nb of NB3[gap]) {
      if (nb === prevGap) continue;
      const from = gap;
      b[from] = b[nb];
      b[nb] = 0;
      gap = nb;
      path.push(nb);
      const r = search(g + 1, bound, from);
      if (r === FOUND) return FOUND;
      if (r < min) min = r;
      path.pop();
      gap = from;
      b[nb] = b[from];
      b[from] = 0;
    }
    return min;
  }

  let bound = heuristic3(b);
  for (;;) {
    const r = search(0, bound, -1);
    if (r === FOUND) return path;
    if (r === Infinity) return null; // unsolvable
    bound = r;
  }
}

export function solve(tiles, n) {
  if (isSolved(tiles)) return [];
  if (n === 3) return solve3(tiles);

  const b = tiles.slice();
  const C = n * n;
  const nb = neighbourTable(n);
  const locked = new Uint8Array(C);
  const moves = [];
  const parent = new Int32Array(C * C * C);
  const queue = new Int32Array(C * C * C);

  const apply = (cells) => {
    let gap = b.indexOf(0);
    for (const m of cells) {
      b[gap] = b[m];
      b[m] = 0;
      gap = m;
      moves.push(m);
    }
  };

  // Breadth-first search over (gap, tile positions) for one or two target tiles.
  // Other tiles are interchangeable here, so the search space stays tiny.
  const place = (goals) => {
    const two = goals.length === 2;
    const g1 = goals[0];
    const g2 = two ? goals[1] : 0;
    let p1 = b.indexOf(g1 + 1);
    let p2 = two ? b.indexOf(g2 + 1) : 0;
    const done = (a, c) => a === g1 && (!two || c === g2);
    if (done(p1, p2)) {
      for (const g of goals) locked[g] = 1;
      return;
    }
    const enc = (gap, a, c) => (gap * C + a) * C + c;
    parent.fill(-1);
    const start = enc(b.indexOf(0), p1, p2);
    parent[start] = start;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    let found = -1;
    while (head < tail) {
      const s = queue[head++];
      const c2 = s % C;
      const c1 = ((s / C) | 0) % C;
      const gap = (s / (C * C)) | 0;
      for (const m of nb[gap]) {
        if (locked[m]) continue;
        const a = m === c1 ? gap : c1;
        const c = two && m === c2 ? gap : c2;
        const ns = enc(m, a, c);
        if (parent[ns] !== -1) continue;
        parent[ns] = s;
        if (done(a, c)) {
          found = ns;
          head = tail;
          break;
        }
        queue[tail++] = ns;
      }
    }
    if (found === -1) throw new Error('Solver could not place tile');
    const cells = [];
    for (let s = found; s !== start; s = parent[s]) cells.push((s / (C * C)) | 0);
    cells.reverse();
    apply(cells);
    for (const g of goals) locked[g] = 1;
  };

  for (let o = 0; o <= n - 4; o++) {
    for (let c = o; c <= n - 3; c++) place([o * n + c]);
    place([o * n + n - 2, o * n + n - 1]);
    for (let r = o + 1; r <= n - 3; r++) place([r * n + o]);
    place([(n - 2) * n + o, (n - 1) * n + o]);
  }

  // Finish the bottom-right 3x3 optimally.
  const o = n - 3;
  const sub = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const v = b[(o + r) * n + (o + c)];
      if (!v) {
        sub.push(0);
        continue;
      }
      const g = v - 1;
      sub.push((((g / n) | 0) - o) * 3 + ((g % n) - o) + 1);
    }
  }
  const tail3 = solve3(sub);
  if (!tail3) throw new Error('Unsolvable board');
  apply(tail3.map((m) => (o + ((m / 3) | 0)) * n + (o + (m % 3))));
  return moves;
}

export function nextMove(tiles, n) {
  const path = solve(tiles, n);
  return path && path.length ? path[0] : -1;
}
