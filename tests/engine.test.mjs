import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Puzzle,
  shuffleTiles,
  isSolvable,
  isSolved,
  solvedTiles,
  correctCount,
} from '../js/engine.js';
import { solve, solve3 } from '../js/solver.js';

// Small deterministic RNG so failures are reproducible.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function play(tiles, n, cells) {
  const p = new Puzzle(n, tiles);
  for (const cell of cells) {
    const moved = p.slide(cell);
    assert.equal(moved.length, 1, `solver step ${cell} must move exactly one adjacent tile`);
  }
  return p;
}

test('solved board is recognised', () => {
  for (let n = 3; n <= 6; n++) {
    assert.ok(isSolved(solvedTiles(n)));
    assert.ok(isSolvable(solvedTiles(n), n));
  }
});

test('shuffles are solvable, unsolved and well mixed', () => {
  const r = rng(1);
  for (let n = 3; n <= 6; n++) {
    for (let i = 0; i < 300; i++) {
      const t = shuffleTiles(n, r);
      assert.equal(t.length, n * n);
      assert.deepEqual([...t].sort((a, b) => a - b), [...Array(n * n).keys()]);
      assert.ok(isSolvable(t, n), `unsolvable ${n}x${n}: ${t}`);
      assert.ok(!isSolved(t));
      assert.ok(correctCount(t) <= Math.max(1, Math.floor(n * n * 0.2)));
    }
  }
});

test('parity check rejects a swapped pair', () => {
  for (let n = 3; n <= 6; n++) {
    const t = solvedTiles(n);
    [t[0], t[1]] = [t[1], t[0]];
    assert.ok(!isSolvable(t, n));
  }
});

test('slide moves a whole line toward the gap', () => {
  // Gap at top-left, tap the far right of the row: three tiles shift left.
  const t = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const p = new Puzzle(4, t);
  assert.ok(p.canSlide(3));
  assert.ok(!p.canSlide(5));
  assert.equal(p.directionOf(3), 'left');
  const moved = p.slide(3);
  assert.deepEqual(moved.map((m) => m.value), [1, 2, 3]);
  assert.deepEqual(p.tiles.slice(0, 4), [1, 2, 3, 0]);
  assert.equal(p.gap, 3);
  // Column slide.
  const moved2 = p.slide(15);
  assert.deepEqual(moved2.map((m) => m.value), [7, 11, 15]);
  assert.equal(p.gap, 15);
  assert.deepEqual(p.slide(5), []);
});

test('arrow semantics: the tile moves in the arrow direction', () => {
  const p = new Puzzle(3, [1, 2, 3, 4, 0, 5, 6, 7, 8]);
  assert.equal(p.cellForDirection('up'), 7); // tile below the gap moves up
  assert.equal(p.cellForDirection('down'), 1);
  assert.equal(p.cellForDirection('left'), 5);
  assert.equal(p.cellForDirection('right'), 3);
  const edge = new Puzzle(3, solvedTiles(3));
  assert.equal(edge.cellForDirection('up'), -1);
  assert.equal(edge.cellForDirection('left'), -1);
});

test('3x3 solver is optimal on known positions', () => {
  // One move away.
  assert.equal(solve3([1, 2, 3, 4, 5, 6, 7, 0, 8]).length, 1);
  // A known 31-move position (the hardest 8-puzzle instance).
  const hardest = [8, 6, 7, 2, 5, 4, 3, 0, 1];
  assert.equal(solve3(hardest).length, 31);
});

test('solver solves random boards of every size', () => {
  const r = rng(7);
  const stats = {};
  for (let n = 3; n <= 6; n++) {
    const lengths = [];
    let worstMs = 0;
    const runs = n === 3 ? 200 : 60;
    for (let i = 0; i < runs; i++) {
      const t = shuffleTiles(n, r);
      const t0 = performance.now();
      const path = solve(t, n);
      worstMs = Math.max(worstMs, performance.now() - t0);
      const p = play(t, n, path);
      assert.ok(p.isSolved(), `${n}x${n} not solved`);
      lengths.push(path.length);
    }
    const avg = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    stats[`${n}x${n}`] = { avg: Math.round(avg), min: Math.min(...lengths), max: Math.max(...lengths), worstMs: Math.round(worstMs) };
  }
  console.log('solver stats', stats);
});

test('solver resumes from a partly solved board', () => {
  const r = rng(3);
  const t = shuffleTiles(5, r);
  const path = solve(t, 5);
  const p = play(t, 5, path.slice(0, Math.floor(path.length / 2)));
  const rest = solve(p.tiles, 5);
  assert.ok(play(p.tiles, 5, rest).isSolved());
});
