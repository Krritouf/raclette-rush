// The effects that only look: flying crumbs, words popping up over the wheel, the screen shake.
// They use Math.random, never the run's Rng, so they never change the game.

import { DISPLAY, INK } from './art';

/** A crumb, a snowflake or a splinter. */
interface Particle { x: number; y: number; vx: number; vy: number; life: number; c: string; sz: number }

/** A soft puff of dust that swells and fades. */
interface Puff { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; c: string }

/** A puddle of melted cheese on the ground, left by the wheel under the turbo. */
interface Drip { x: number; y: number; tilt: number; w: number; life: number }

/** A word that floats up and fades. */
interface PopText { x: number; y: number; s: string; col: string; life: number; size: number }

const rnd = (a: number, b: number): number => a + Math.random() * (b - a);

/** The effects of the world, in world units. */
export class Fx {
  particles: Particle[] = [];
  texts: PopText[] = [];
  puffs: Puff[] = [];
  drips: Drip[] = [];
  shake = 0;

  /** n particles from (x, y), upward, in the given colours. */
  burst(x: number, y: number, cols: string[], n: number, spd: number): void {
    for (let i = 0; i < n; i++) {
      const a = rnd(-Math.PI, 0), s = rnd(spd * 0.3, spd);
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.4, 0.9), c: cols[i % cols.length], sz: rnd(3, 6) });
    }
  }

  /** A puff of dust (and a blade of grass now and then) kicked up behind a rolling wheel at (x, y). */
  dust(x: number, y: number, speed: number, snow = false): void {
    const k = Math.min(1, speed / 1200);
    this.puffs.push({ x: x + rnd(-4, 4), y: y - rnd(0, 4), vx: rnd(-60, -20) - 40 * k, vy: rnd(-40, -10), r: rnd(3, 6) + 4 * k, life: 0, max: rnd(0.35, 0.6), c: Math.random() < 0.5 ? '#eef3e2' : '#dfe9cc' });
    if (snow) { if (Math.random() < 0.5) this.particles.push({ x, y: y - 2, vx: rnd(-180, -60), vy: rnd(-240, -100), life: rnd(0.3, 0.6), c: '#ffffff', sz: rnd(2, 4) }); return; }
    if (Math.random() < 0.35) this.particles.push({ x, y: y - 2, vx: rnd(-160, -60), vy: rnd(-260, -120) * (0.6 + k), life: rnd(0.3, 0.6), c: Math.random() < 0.5 ? '#6fb44c' : '#9fd46a', sz: rnd(2, 3.5) });
  }

  /** A puddle of melted cheese at (x, y) on a ground tilted by `tilt` radians. */
  drip(x: number, y: number, tilt: number): void {
    this.drips.push({ x, y, tilt, w: rnd(7, 13), life: 2.4 });
    if (Math.random() < 0.4) this.particles.push({ x, y: y - 6, vx: rnd(-200, -60), vy: rnd(-220, -80), life: rnd(0.3, 0.6), c: Math.random() < 0.5 ? '#ffc93c' : '#ffe27a', sz: rnd(3, 5) });
  }

  /** The puddles, drawn on the ground, under everything else. */
  drawGround(ctx: CanvasRenderingContext2D): void {
    for (const d of this.drips) {
      const a = Math.min(1, d.life / 0.8);
      ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.tilt);
      ctx.globalAlpha = 0.85 * a;
      ctx.fillStyle = '#e9a92a'; ctx.beginPath(); ctx.ellipse(0, 0.5, d.w + 1, 3.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd04d'; ctx.beginPath(); ctx.ellipse(0, -0.3, d.w, 2.8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.ellipse(-d.w * 0.35, -1, d.w * 0.25, 0.9, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** A word over (x, y). */
  pop(x: number, y: number, s: string, col = '#fff', size = 18): void {
    this.texts.push({ x, y, s, col, life: 1.1, size });
  }

  update(dt: number): void {
    for (const q of this.particles) { q.vy += 1100 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
    this.particles = this.particles.filter(q => q.life > 0);
    for (const f of this.puffs) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy *= 1 - dt * 3; f.life += dt; }
    this.puffs = this.puffs.filter(f => f.life < f.max);
    for (const d of this.drips) d.life -= dt;
    this.drips = this.drips.filter(d => d.life > 0);
    for (const t of this.texts) { t.y -= 50 * dt; t.life -= dt; }
    this.texts = this.texts.filter(t => t.life > 0);
    this.shake = Math.max(0, this.shake - dt);
  }

  /** Draws the puffs, particles and words; tr translates the words, which stay between left and right. */
  draw(ctx: CanvasRenderingContext2D, tr: (s: string) => string, left = -Infinity, right = Infinity): void {
    for (const f of this.puffs) {
      const k = f.life / f.max;
      ctx.globalAlpha = 0.55 * (1 - k);
      ctx.fillStyle = f.c; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 + k * 1.6), 0, Math.PI * 2); ctx.fill();
    }
    for (const q of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life * 1.5));
      ctx.fillStyle = q.c; ctx.beginPath(); ctx.arc(q.x, q.y, q.sz / 2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const t of this.texts) {
      ctx.globalAlpha = Math.max(0, Math.min(1, t.life));
      ctx.font = `${t.size}px ${DISPLAY}`;
      const s = tr(t.s), half = ctx.measureText(s).width / 2 + t.size * 0.4;
      const x = right - left > half * 2 ? Math.max(left + half, Math.min(right - half, t.x)) : t.x;
      ctx.lineJoin = 'round'; ctx.lineWidth = t.size * 0.28; ctx.strokeStyle = INK; ctx.strokeText(s, x, t.y);
      ctx.fillStyle = t.col; ctx.fillText(s, x, t.y);
    }
    ctx.globalAlpha = 1;
  }

  clear(): void { this.particles = []; this.texts = []; this.puffs = []; this.drips = []; this.shake = 0; }
}
