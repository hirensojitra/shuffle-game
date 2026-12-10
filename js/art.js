// "Originals": pictures painted in code. They load instantly, work offline,
// and are designed so that every part of the picture looks different.
// Each piece is deterministic, so a saved game reopens on the same picture.

export const ARTWORKS = [
  { id: 'bauhaus', title: 'Bauhaus' },
  { id: 'tidewater', title: 'Tidewater' },
  { id: 'ridges', title: 'Ridges' },
  { id: 'orbit', title: 'Orbit' },
  { id: 'arches', title: 'Arches' },
  { id: 'ripple', title: 'Ripple' },
  { id: 'patchwork', title: 'Patchwork' },
  { id: 'meadow', title: 'Meadow' },
];

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

function vgrad(ctx, s, stops, y0 = 0, y1 = s) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}

function circle(ctx, x, y, r, fill) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

// Midpoint displacement ridge line: returns y values across the width.
function ridge(rng, count, base, amp, rough = 0.55) {
  const pts = new Array(count + 1).fill(0);
  pts[0] = base + (rng() - 0.5) * amp;
  pts[count] = base + (rng() - 0.5) * amp;
  let step = count;
  let a = amp;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < count; i += step) {
      pts[i] = (pts[i - half] + pts[i + half]) / 2 + (rng() - 0.5) * a;
    }
    a *= rough;
    step = half;
  }
  return pts;
}

function fillRidge(ctx, s, pts, color) {
  const n = pts.length - 1;
  ctx.beginPath();
  ctx.moveTo(0, s);
  pts.forEach((y, i) => ctx.lineTo((i / n) * s, y));
  ctx.lineTo(s, s);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function grain(ctx, s, amount, rng) {
  const img = ctx.getImageData(0, 0, s, s);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rng() - 0.5) * amount;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
}

const painters = {
  bauhaus(ctx, s, rng) {
    const pal = ['#efe4cf', '#e2a52e', '#c4532f', '#1e3557', '#3d8a7a', '#1b1b1b', '#e8a7a0'];
    const cells = 4;
    const c = s / cells;
    ctx.fillStyle = '#efe4cf';
    ctx.fillRect(0, 0, s, s);
    for (let gy = 0; gy < cells; gy++) {
      for (let gx = 0; gx < cells; gx++) {
        const x = gx * c;
        const y = gy * c;
        const bg = pick(rng, pal);
        let fg = pick(rng, pal);
        while (fg === bg) fg = pick(rng, pal);
        ctx.fillStyle = bg;
        ctx.fillRect(x, y, c + 1, c + 1);
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, c, c);
        ctx.clip();
        ctx.fillStyle = fg;
        const kind = Math.floor(rng() * 7);
        const corner = Math.floor(rng() * 4);
        const cx = x + (corner % 2) * c;
        const cy = y + Math.floor(corner / 2) * c;
        if (kind === 0) {
          circle(ctx, cx, cy, c, fg);
        } else if (kind === 1) {
          const side = Math.floor(rng() * 4);
          const hx = side === 0 ? x + c / 2 : side === 1 ? x + c : side === 2 ? x + c / 2 : x;
          const hy = side === 0 ? y : side === 1 ? y + c / 2 : side === 2 ? y + c : y + c / 2;
          circle(ctx, hx, hy, c / 2, fg);
        } else if (kind === 2) {
          circle(ctx, x + c / 2, y + c / 2, c * 0.38, fg);
          let inner = pick(rng, pal);
          while (inner === fg) inner = pick(rng, pal);
          circle(ctx, x + c / 2, y + c / 2, c * 0.16, inner);
        } else if (kind === 3) {
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(x + c - (cx - x), cy);
          ctx.lineTo(cx, y + c - (cy - y));
          ctx.closePath();
          ctx.fill();
        } else if (kind === 4) {
          const bars = 3 + Math.floor(rng() * 2);
          const vertical = rng() > 0.5;
          for (let b = 0; b < bars; b++) {
            if (b % 2) continue;
            const t = (b / bars) * c;
            if (vertical) ctx.fillRect(x + t, y, c / bars, c);
            else ctx.fillRect(x, y + t, c, c / bars);
          }
        } else if (kind === 5) {
          ctx.beginPath();
          ctx.arc(cx, cy, c * 0.95, 0, Math.PI * 2);
          ctx.arc(cx, cy, c * 0.55, 0, Math.PI * 2, true);
          ctx.fill();
        } else {
          const d = c / 4;
          for (let i = 0; i < 3; i++) {
            for (let j = 0; j < 3; j++) circle(ctx, x + d + i * d, y + d + j * d, c * 0.07, fg);
          }
        }
        ctx.restore();
      }
    }
  },

  tidewater(ctx, s, rng) {
    const horizon = s * 0.58;
    ctx.fillStyle = vgrad(ctx, s, [
      [0, '#1d2148'],
      [0.32, '#5b3a6f'],
      [0.48, '#c8606a'],
      [0.58, '#f3a36a'],
    ], 0, horizon);
    ctx.fillRect(0, 0, s, horizon);
    // Thin clouds.
    for (let i = 0; i < 6; i++) {
      const y = s * (0.12 + rng() * 0.34);
      const x = s * rng();
      const w = s * (0.18 + rng() * 0.3);
      ctx.fillStyle = `rgba(255, 214, 190, ${0.12 + rng() * 0.16})`;
      ctx.beginPath();
      ctx.ellipse(x, y, w / 2, s * 0.008 + rng() * s * 0.01, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sun with the classic stripe cut-outs.
    const sx = s * 0.63;
    const sy = horizon - s * 0.06;
    const sr = s * 0.17;
    const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
    sg.addColorStop(0, '#ffe7a8');
    sg.addColorStop(1, '#ff7f57');
    circle(ctx, sx, sy, sr, sg);
    for (let i = 0; i < 6; i++) {
      const y = sy + sr * (0.05 + i * 0.16);
      ctx.fillStyle = '#e88a68';
      ctx.fillRect(sx - sr, y, sr * 2, sr * (0.03 + i * 0.018));
    }
    // Sea bands.
    const bands = ['#3d3f7a', '#34356d', '#2b2c60', '#232454', '#1b1c48', '#15163c', '#101131'];
    const bh = (s - horizon) / bands.length;
    bands.forEach((col, i) => {
      const y0 = horizon + i * bh;
      ctx.beginPath();
      ctx.moveTo(0, s);
      const amp = s * (0.004 + i * 0.003);
      const freq = 3 + i * 1.3;
      const phase = rng() * Math.PI * 2;
      for (let x = 0; x <= s; x += s / 120) {
        ctx.lineTo(x, y0 + Math.sin((x / s) * Math.PI * freq + phase) * amp);
      }
      ctx.lineTo(s, s);
      ctx.closePath();
      ctx.fillStyle = col;
      ctx.fill();
    });
    // Reflection.
    for (let i = 0; i < 16; i++) {
      const y = horizon + s * 0.012 + i * s * 0.022;
      const w = sr * (1.5 - i * 0.07) * (0.6 + rng() * 0.5);
      ctx.fillStyle = `rgba(255, 176, 120, ${0.75 - i * 0.04})`;
      ctx.fillRect(sx - w / 2 + (rng() - 0.5) * s * 0.03, y, w, s * 0.006);
    }
    // Birds.
    ctx.strokeStyle = '#1d2148';
    ctx.lineWidth = s * 0.004;
    ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const bx = s * (0.14 + i * 0.07 + rng() * 0.03);
      const by = s * (0.2 + rng() * 0.12);
      const bw = s * (0.018 + rng() * 0.01);
      ctx.beginPath();
      ctx.moveTo(bx - bw, by - bw * 0.4);
      ctx.quadraticCurveTo(bx - bw * 0.4, by - bw * 0.5, bx, by);
      ctx.quadraticCurveTo(bx + bw * 0.4, by - bw * 0.5, bx + bw, by - bw * 0.4);
      ctx.stroke();
    }
  },

  ridges(ctx, s, rng) {
    ctx.fillStyle = vgrad(ctx, s, [
      [0, '#172340'],
      [0.35, '#3a5486'],
      [0.62, '#c99a92'],
      [0.75, '#f0c49a'],
    ]);
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      const y = rng() * s * 0.4;
      circle(ctx, rng() * s, y, rng() * s * 0.0022 + 0.5, `rgba(255,255,240,${0.3 + rng() * 0.6 * (1 - y / (s * 0.4))})`);
    }
    circle(ctx, s * 0.24, s * 0.2, s * 0.058, '#fbefd2');
    circle(ctx, s * 0.24, s * 0.2, s * 0.09, 'rgba(251, 239, 210, 0.08)');
    const layers = [
      ['#8c93b8', 0.5, 0.16],
      ['#6b7299', 0.58, 0.15],
      ['#4d5479', 0.66, 0.13],
      ['#343a5c', 0.74, 0.12],
      ['#1d2238', 0.84, 0.1],
    ];
    layers.forEach(([col, base, amp], i) => {
      const pts = ridge(rng, 128, s * base, s * amp, 0.56);
      fillRidge(ctx, s, pts, col);
      // Mist sitting in the valleys.
      if (i < layers.length - 1) {
        const mist = ctx.createLinearGradient(0, s * (base + 0.02), 0, s * (base + 0.12));
        mist.addColorStop(0, 'rgba(240, 196, 154, 0)');
        mist.addColorStop(1, `rgba(240, 196, 154, ${0.18 - i * 0.03})`);
        ctx.fillStyle = mist;
        ctx.fillRect(0, s * base, s, s * 0.14);
      }
      if (i === layers.length - 1) {
        ctx.fillStyle = '#121626';
        for (let t = 0; t < 26; t++) {
          const tx = rng() * s;
          const idx = Math.round((tx / s) * 128);
          const ty = pts[idx] + s * 0.02;
          const th = s * (0.05 + rng() * 0.07);
          const tw = th * 0.32;
          ctx.beginPath();
          ctx.moveTo(tx, ty - th);
          ctx.lineTo(tx + tw, ty);
          ctx.lineTo(tx - tw, ty);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillRect(0, s * 0.95, s, s * 0.05);
      }
    });
  },

  orbit(ctx, s, rng) {
    const bg = ctx.createRadialGradient(s * 0.7, s * 0.3, 0, s * 0.7, s * 0.3, s * 0.9);
    bg.addColorStop(0, '#26306b');
    bg.addColorStop(1, '#0b0f29');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 220; i++) {
      circle(ctx, rng() * s, rng() * s, rng() * s * 0.0025 + 0.4, `rgba(230,235,255,${0.25 + rng() * 0.7})`);
    }
    // Orbit lines.
    ctx.strokeStyle = 'rgba(180, 190, 255, 0.22)';
    ctx.lineWidth = s * 0.002;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(s * 0.32, s * 0.7, s * (0.3 + i * 0.14), s * (0.12 + i * 0.06), -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Banded planet.
    const px = s * 0.32;
    const py = s * 0.7;
    const pr = s * 0.22;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.clip();
    const bands = ['#f4b46a', '#e8875a', '#f7d3a1', '#c65f4e', '#f0a160', '#8f3f45', '#f7c98c'];
    let y = py - pr;
    let i = 0;
    while (y < py + pr) {
      const h = pr * (0.08 + rng() * 0.16);
      ctx.fillStyle = bands[i++ % bands.length];
      ctx.save();
      ctx.translate(px, y);
      ctx.rotate(-0.35);
      ctx.fillRect(-pr * 2, 0, pr * 4, h + 1);
      ctx.restore();
      y += h;
    }
    const shade = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, pr * 0.2, px, py, pr * 1.05);
    shade.addColorStop(0, 'rgba(255,255,255,0.12)');
    shade.addColorStop(1, 'rgba(8,10,30,0.6)');
    ctx.fillStyle = shade;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    ctx.restore();
    // Ring.
    ctx.strokeStyle = 'rgba(247, 211, 161, 0.85)';
    ctx.lineWidth = s * 0.014;
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.7, pr * 0.42, -0.35, Math.PI * 0.92, Math.PI * 2.08);
    ctx.stroke();
    // Moons.
    circle(ctx, s * 0.78, s * 0.24, s * 0.07, '#c9d2ff');
    circle(ctx, s * 0.8, s * 0.22, s * 0.07, '#26306b');
    circle(ctx, s * 0.66, s * 0.5, s * 0.025, '#9fe3d1');
    circle(ctx, s * 0.88, s * 0.62, s * 0.016, '#ffb3c7');
    // Comet.
    const cg = ctx.createLinearGradient(s * 0.45, s * 0.12, s * 0.12, s * 0.3);
    cg.addColorStop(0, 'rgba(255,255,255,0.95)');
    cg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = cg;
    ctx.lineWidth = s * 0.008;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s * 0.45, s * 0.12);
    ctx.lineTo(s * 0.12, s * 0.3);
    ctx.stroke();
  },

  arches(ctx, s) {
    ctx.fillStyle = '#f1e3cc';
    ctx.fillRect(0, 0, s, s);
    const sets = [
      { x: 0.3, y: 1.02, r: 0.62, pal: ['#c4532f', '#e59a5b', '#f1c27d', '#9a3b2a', '#f1e3cc'] },
      { x: 0.86, y: 0.62, r: 0.36, pal: ['#2f5d62', '#5e8b7e', '#a7c4a0', '#dfe8cf', '#f1e3cc'] },
      { x: 0.12, y: 0.32, r: 0.22, pal: ['#e0a96d', '#c4532f', '#f1e3cc'] },
    ];
    for (const set of sets) {
      const bands = set.pal.length;
      for (let b = 0; b < bands; b++) {
        circle(ctx, set.x * s, set.y * s, set.r * s * (1 - b / bands), set.pal[b]);
      }
    }
    // Sun and dots.
    circle(ctx, s * 0.66, s * 0.2, s * 0.09, '#e59a5b');
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 3; j++) circle(ctx, s * (0.42 + i * 0.045), s * (0.36 + j * 0.045), s * 0.008, '#9a3b2a');
    }
    // Ground line.
    ctx.fillStyle = '#2f5d62';
    ctx.fillRect(0, s * 0.94, s, s * 0.06);
    ctx.strokeStyle = '#2f5d62';
    ctx.lineWidth = s * 0.006;
    ctx.beginPath();
    for (let x = 0; x <= s; x += s / 60) ctx.lineTo(x, s * 0.9 + Math.sin(x / s * 30) * s * 0.008);
    ctx.stroke();
  },

  ripple(ctx, s) {
    const pal = ['#14213d', '#fca311', '#e5e5e5', '#e63946', '#457b9d', '#a8dadc', '#f1faee', '#2a9d8f', '#e9c46a', '#f4a261'];
    const cx = s * 0.36;
    const cy = s * 0.42;
    const maxR = Math.hypot(s, s);
    const ring = s * 0.045;
    let k = 0;
    for (let r = maxR; r > 0; r -= ring) {
      circle(ctx, cx, cy, r, pal[k++ % pal.length]);
    }
    // A second, offset set clipped into a quarter for tension.
    ctx.save();
    ctx.beginPath();
    ctx.rect(s * 0.55, s * 0.55, s * 0.45, s * 0.45);
    ctx.clip();
    k = 3;
    for (let r = maxR; r > 0; r -= ring * 0.7) circle(ctx, s, s, r, pal[k++ % pal.length]);
    ctx.restore();
    ctx.strokeStyle = '#14213d';
    ctx.lineWidth = s * 0.008;
    ctx.strokeRect(s * 0.55, s * 0.55, s * 0.45 + 2, s * 0.45 + 2);
  },

  patchwork(ctx, s, rng) {
    const n = 8;
    const c = s / n;
    const warm = ['#9b2226', '#ae2012', '#bb3e03', '#ca6702', '#ee9b00', '#e9d8a6'];
    const cool = ['#005f73', '#0a9396', '#94d2bd', '#e9d8a6', '#3d405b', '#81b29a'];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const t = (x + y) / (2 * n - 2);
        const palA = t < 0.5 ? warm : cool;
        const a = palA[(x * 7 + y * 3) % palA.length];
        const b = (t < 0.5 ? cool : warm)[Math.floor(rng() * 6)];
        const px = x * c;
        const py = y * c;
        ctx.fillStyle = a;
        ctx.fillRect(px, py, c + 1, c + 1);
        ctx.fillStyle = b;
        ctx.beginPath();
        const o = Math.floor(rng() * 4);
        const pts = [
          [px, py],
          [px + c, py],
          [px + c, py + c],
          [px, py + c],
        ];
        ctx.moveTo(...pts[o]);
        ctx.lineTo(...pts[(o + 1) % 4]);
        ctx.lineTo(...pts[(o + 2) % 4]);
        ctx.closePath();
        ctx.fill();
        if (rng() > 0.82) circle(ctx, px + c / 2, py + c / 2, c * 0.18, '#f6f1e7');
      }
    }
    // Stitch lines.
    ctx.strokeStyle = 'rgba(246, 241, 231, 0.55)';
    ctx.lineWidth = s * 0.0025;
    ctx.setLineDash([s * 0.008, s * 0.006]);
    for (let i = 1; i < n; i++) {
      ctx.beginPath();
      ctx.moveTo(i * c, 0);
      ctx.lineTo(i * c, s);
      ctx.moveTo(0, i * c);
      ctx.lineTo(s, i * c);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  },

  meadow(ctx, s, rng) {
    ctx.fillStyle = vgrad(ctx, s, [
      [0, '#a9d3e0'],
      [0.5, '#e8f1df'],
    ], 0, s * 0.6);
    ctx.fillRect(0, 0, s, s);
    circle(ctx, s * 0.78, s * 0.18, s * 0.08, '#ffd166');
    circle(ctx, s * 0.78, s * 0.18, s * 0.12, 'rgba(255, 209, 102, 0.18)');
    // Clouds.
    const cloud = (x, y, w) => {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(x + (i - 2) * w * 0.22, y - Math.sin((i / 4) * Math.PI) * w * 0.12, w * 0.2, w * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    cloud(s * 0.24, s * 0.16, s * 0.3);
    cloud(s * 0.55, s * 0.3, s * 0.2);
    const hills = [
      ['#9dc183', 0.5, 0.12],
      ['#74a65b', 0.6, 0.1],
      ['#4f8a45', 0.72, 0.08],
      ['#2f6b3a', 0.84, 0.06],
    ];
    const ridges = hills.map(([col, base, amp]) => {
      const pts = ridge(rng, 64, s * base, s * amp, 0.45);
      fillRidge(ctx, s, pts, col);
      return pts;
    });
    // A path winding down.
    ctx.fillStyle = '#e9d8a6';
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.6);
    ctx.bezierCurveTo(s * 0.3, s * 0.72, s * 0.72, s * 0.82, s * 0.38, s);
    ctx.lineTo(s * 0.58, s);
    ctx.bezierCurveTo(s * 0.86, s * 0.82, s * 0.38, s * 0.72, s * 0.52, s * 0.6);
    ctx.fill();
    // Flowers on the near hills.
    const petals = ['#ef476f', '#ffd166', '#ffffff', '#f78c6b', '#c77dff'];
    for (let i = 0; i < 70; i++) {
      const x = rng() * s;
      const layer = 2 + Math.floor(rng() * 2);
      const pts = ridges[layer];
      const top = pts[Math.round((x / s) * 64)];
      const y = top + rng() * (s - top);
      const r = s * (0.006 + ((y - s * 0.6) / s) * 0.03);
      const col = pick(rng, petals);
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        circle(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.75, col);
      }
      circle(ctx, x, y, r * 0.55, '#7a4e1d');
    }
  },
};

// Paint a piece onto a new canvas of the given pixel size.
export function paint(id, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const rng = seeded(hash(id));
  (painters[id] || painters.bauhaus)(ctx, size, rng);
  grain(ctx, size, size > 400 ? 14 : 10, seeded(hash(id) ^ 0x9e3779b9));
  return canvas;
}

const cache = new Map();

// Object URL for a piece at a size, cached for the session.
export function artUrl(id, size) {
  const key = `${id}@${size}`;
  if (cache.has(key)) return cache.get(key);
  const p = new Promise((resolve) => {
    const canvas = paint(id, size);
    if (canvas.toBlob) {
      canvas.toBlob((blob) => resolve(blob ? URL.createObjectURL(blob) : canvas.toDataURL('image/png')), 'image/png');
    } else {
      resolve(canvas.toDataURL('image/png'));
    }
  });
  cache.set(key, p);
  return p;
}
