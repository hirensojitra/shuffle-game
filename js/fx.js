// Celebration effects and haptics.

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Confetti {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.parts = [];
    this.raf = 0;
    this.style = { shape: 'spark', colors: ['#fff'] };
    this.tick = this.tick.bind(this);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
  }

  // Burst from a rectangle on screen (the board).
  burst(rect, style) {
    if (reducedMotion()) return;
    this.style = style;
    this.resize();
    const count = Math.round(Math.min(180, 90 + rect.width / 4));
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const x = fromLeft ? rect.left + rect.width * 0.15 : rect.right - rect.width * 0.15;
      const y = rect.top + rect.height * 0.45;
      const angle = (fromLeft ? -Math.PI * 0.62 : -Math.PI * 0.38) + (Math.random() - 0.5) * 0.9;
      const speed = 7 + Math.random() * 9;
      this.parts.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.4,
        size: 5 + Math.random() * 6,
        color: style.colors[i % style.colors.length],
        life: 0,
        ttl: 130 + Math.random() * 70,
        sway: Math.random() * Math.PI * 2,
      });
    }
    if (!this.raf) this.raf = requestAnimationFrame(this.tick);
  }

  tick() {
    const { ctx, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const shape = this.style.shape;
    ctx.globalCompositeOperation = shape === 'dot' ? 'multiply' : 'source-over';
    const leafy = shape === 'leaf';
    this.parts = this.parts.filter((p) => p.life < p.ttl && p.y < window.innerHeight + 40);
    for (const p of this.parts) {
      p.life += 1;
      p.vy += leafy ? 0.12 : 0.28;
      p.vx *= leafy ? 0.96 : 0.985;
      p.vy *= leafy ? 0.96 : 0.99;
      if (leafy) p.vx += Math.sin(p.life * 0.08 + p.sway) * 0.18;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      const fade = Math.min(1, (p.ttl - p.life) / 30);
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.color;
      ctx.save();
      if (shape === 'pixel') {
        const g = 4;
        ctx.fillRect(Math.round(p.x / g) * g, Math.round(p.y / g) * g, g * 2, g * 2);
      } else {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (shape === 'strip') {
          ctx.scale(1, Math.cos(p.life * 0.25 + p.sway));
          ctx.fillRect(-p.size * 0.3, -p.size, p.size * 0.6, p.size * 2);
        } else if (shape === 'leaf') {
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size * 0.5, p.size * 1.1, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = fade * 0.35;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-0.5, -p.size, 1, p.size * 2);
        } else if (shape === 'dot') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // spark: a short streak with a bright head
          ctx.fillRect(-p.size * 0.12, -p.size * 0.9, p.size * 0.24, p.size * 1.8);
          ctx.beginPath();
          ctx.arc(0, -p.size * 0.9, p.size * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    if (this.parts.length) {
      this.raf = requestAnimationFrame(this.tick);
    } else {
      this.raf = 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }
}

export const canVibrate = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';

export function vibrate(pattern) {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(pattern);
  } catch {}
}
