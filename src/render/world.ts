// The world on screen, in the look of src/render/art.ts: the sky, three ranges of mountains (drawn
// once into repeating strips, then scrolled), clouds, the slope with its grass and flowers, the
// trees, the potatoes, the bonuses, the obstacles and the wheel, seen through a camera that
// follows the wheel.

import type { Run } from '../game/run';
import {
  DISPLAY, INK, artAccessory, artChalet, artCloud, artCow, artFarFir, artFence, artFinishArch, artFir, artFlower, artPotato, artPowerBubble, artPowerIcon,
  artRangeTile, artRock, artSky, artWheel,
} from './art';
import { ghostAt, type Ghost } from '../game/ghost';
import type { Barn, CowReaction, Obstacle, Spring } from '../game/terrain';
import type { Fx } from './fx';
import { starsFor } from '../game/levels';
import { FEAST_HALF_WIDTH, feastMood, friendsFeast } from './guests';

type Ctx = CanvasRenderingContext2D;

/** The screen: its size in CSS pixels, the pixel ratio, and the world's scale. */
export interface View {
  W: number; H: number; dpr: number;
  /** World units to CSS pixels. */
  S: number;
}

/** The world's visible height and width, in world units, at least. */
export const WORLD_H = 540, WORLD_W = 700;

/** The world's scale for a screen: the slope must fit both ways. */
export function worldScale(W: number, H: number): number {
  return Math.min(H / WORLD_H, W / WORLD_W);
}

/** Follows the wheel, a little ahead of it as it speeds up; past a level's finish line, it frames the feast and zooms in. */
export class Camera {
  x = 0; y = 0;
  /** 1 in play; up to FEAST_ZOOM while the guests cheer. */
  zoom = 1;

  /** Jumps straight to the wheel. */
  snap(run: Run, v: View): void { this.zoom = 1; this.x = this.tx(run, v); this.y = this.ty(run, v); }

  follow(run: Run, v: View, dt: number): void {
    // as close as the screen allows with the arch and the whole table in view
    const feast = Math.max(1, Math.min(FEAST_ZOOM, (v.W / v.S) / FEAST_WIDTH));
    this.zoom += ((run.state === 'won' ? feast : 1) - this.zoom) * Math.min(1, dt * 2.5);
    const k = run.state === 'won' ? 1.5 : 1;
    this.x += (this.tx(run, v) - this.x) * Math.min(1, dt * 7 / k);
    this.y += (this.ty(run, v) - this.y) * Math.min(1, dt * 5 / k);
  }

  private tx(run: Run, v: View): number {
    const vw = v.W / (v.S * this.zoom);
    if (run.state === 'won') return (run.finishX - ARCH_HALF_WIDTH + run.tableX + FEAST_HALF_WIDTH) / 2 - vw / 2;
    return run.m.x - vw * (0.3 - Math.min(0.1, run.m.vx / 9000));
  }
  private ty(run: Run, v: View): number {
    const vh = v.H / (v.S * this.zoom);
    if (run.state === 'won') {
      // once the end panel is up (at the top of the screen), the feast moves down to stay in view below it
      const panelUp = run.wonT > run.tune.finish.celebrate;
      return run.terrain.groundAt(run.tableX) - vh * (panelUp ? 0.97 : 0.68);
    }
    return run.m.y - vh * 0.45;
  }
}

/** How close the camera comes for the feast, at most, and the width it keeps in view (the arch to the table's end, and a margin). */
const FEAST_ZOOM = 1.45, ARCH_HALF_WIDTH = 80, FEAST_WIDTH = 860;

/** A number in [0, 1) that is always the same for the same n: places the grass and flowers. */
function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// ---------- the mountains, drawn once per screen size ----------
/** The backdrop is 600 units tall, scaled to the screen's height; a strip repeats every PERIOD. */
const BACK_H = 600, PERIOD = 1800;
/** Extra height under each strip, so a strip lifted by the camera never shows the sky under it. */
const BACK_EXTRA = 260;
const RANGES = [
  { base: 262, height: 178, col: '#aebfd6', snow: 0.5, seed: 7, parallax: 0.025, firs: false },
  { base: 300, height: 200, col: '#8ea9c8', snow: 0.42, seed: 3, parallax: 0.05, firs: false },
  { base: 372, height: 146, col: '#6f8fb0', snow: 0.3, seed: 11, parallax: 0.12, firs: false },
  { base: 480, height: 92, col: '#5f8f5a', snow: 0, seed: 21, parallax: 0.25, firs: true },
  // the low hills nearest the slope: they fill what a high jump shows below the green hills
  { base: 590, height: 110, col: '#4a8242', snow: 0, seed: 31, parallax: 0.4, firs: true },
];
/** How far up or down each range shifts with the camera's height: the low hills go with the green ones. */
const LIFT = [1, 2, 3, 4, 4];
/** How tall the firs of a range are, and their two greens. */
const FIRS = [{ s: 1, a: '#3f7048', b: '#356541' }, { s: 1.45, a: '#2f6238', b: '#285a32' }];

/** The look of a mountain: a summer day, deep snow, or a night by lantern light. */
export type Theme = 'day' | 'snow' | 'night';

/** The ranges for a theme: under snow the near hills are white. */
function rangesFor(theme: Theme): typeof RANGES {
  if (theme !== 'snow') return RANGES;
  return RANGES.map(r => r.firs ? { ...r, col: r.base > 500 ? '#c7d4e2' : '#bccbdc' } : { ...r, snow: Math.min(0.75, r.snow + 0.2) });
}

class Backdrop {
  private key = '';
  private strips: HTMLCanvasElement[] = [];
  private scale = 1;

  /** The strips for this screen, made again when its height or pixel ratio changes. */
  ensure(H: number, dpr: number, theme: Theme): void {
    const q = Math.min(dpr, 1.5), sb = H / BACK_H, key = `${H}x${q}x${theme}`;
    if (key === this.key) return;
    this.key = key; this.scale = sb * q;
    this.strips = rangesFor(theme).map((r, ri) => {
      const c = document.createElement('canvas');
      c.width = Math.ceil(PERIOD * this.scale); c.height = Math.ceil((BACK_H + BACK_EXTRA) * this.scale);
      const g = c.getContext('2d')!;
      g.scale(this.scale, this.scale);
      artRangeTile(g, PERIOD, r.base, r.height, r.col, r.snow, r.seed);
      if (r.firs) {
        const near = r.base > 500 ? 1 : 0, F = FIRS[near], k = 30 - near * 8;
        for (let i = 0; i < k; i++) {
          const j = i + near * 100, x = (i + hash(j) * 0.6) * PERIOD / k, h = (34 + hash(j + 50) * 22) * F.s;
          for (const dx of [0, PERIOD, -PERIOD]) {
            g.save(); g.translate(x + dx, r.base + 6 - hash(j + 9) * 14 * F.s - near * hash(j + 21) * 40);
            artFarFir(g, h, theme === 'snow' ? (i % 2 ? '#3d6152' : '#2f5245') : i % 2 ? F.a : F.b);
            if (theme === 'snow') { g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.moveTo(0, -h); g.lineTo(h * 0.12, -h * 0.7); g.lineTo(-h * 0.12, -h * 0.7); g.closePath(); g.fill(); }
            g.restore();
          }
        }
      }
      // by night, everything far away sinks into a deep blue, the nearer ranges a little less
      if (theme === 'night') {
        g.globalCompositeOperation = 'source-atop';
        g.fillStyle = `rgba(10,18,48,${0.68 - ri * 0.08})`; g.fillRect(-10, -10, PERIOD + 20, BACK_H + BACK_EXTRA + 20);
        g.globalCompositeOperation = 'source-over';
      }
      return c;
    });
  }

  /** Draws the ranges for a camera at (camX, camY), in CSS pixels. */
  draw(ctx: Ctx, v: View, camX: number, camY: number): void {
    const sb = v.H / BACK_H, py = Math.max(-60, Math.min(60, -camY * 0.01));
    this.strips.forEach((c, i) => {
      const r = RANGES[i], w = PERIOD * sb, h = (BACK_H + BACK_EXTRA) * sb;
      const off = ((camX * r.parallax) % PERIOD + PERIOD) % PERIOD;
      for (let x = -off * sb; x < v.W; x += w) ctx.drawImage(c, Math.floor(x), py * LIFT[i], Math.ceil(w) + 1, h); // a pixel of overlap: no seam between copies
    });
  }
}
const backdrop = new Backdrop();

// ---------- the slope ----------
/** The slope's colours: grass, or snow. */
const SLOPE = {
  day: { top: '#79c055', mid: '#57a043', low: '#2f6e2f', lip: '#3f8a35', lit: '#b4e57c', band: 'rgba(150,215,100,', deep: 'rgba(20,60,25,', under: 'rgba(30,80,30,0.35)' },
  snow: { top: '#f7fbff', mid: '#e3ecf5', low: '#b3c6da', lip: '#9fb6cf', lit: '#ffffff', band: 'rgba(255,255,255,', deep: 'rgba(70,100,140,', under: 'rgba(90,120,160,0.3)' },
};

function drawSlope(ctx: Ctx, run: Run, i0: number, i1: number, x0: number, bottom: number, top: number, theme: Theme): void {
  const T = run.terrain, step = run.tune.terrain.step, C = SLOPE[theme === 'snow' ? 'snow' : 'day'], snow = theme === 'snow';
  const ground = new Path2D(), line = new Path2D();
  ground.moveTo(x0, bottom); ground.lineTo(x0, T.gy[0]);
  line.moveTo(x0, T.gy[0]);
  for (let i = i0; i <= i1; i++) { ground.lineTo(i * step, T.gy[i]); line.lineTo(i * step, T.gy[i]); }
  ground.lineTo(i1 * step, bottom); ground.closePath();
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, C.top); g.addColorStop(0.35, C.mid); g.addColorStop(1, C.low);
  ctx.fillStyle = g; ctx.fill(ground);
  ctx.save(); ctx.clip(ground);
  // soft lighter patches, fixed to the ground
  for (let i = i0 - (i0 % 3); i <= i1; i += 3) {
    if (i < 0) continue;
    ctx.fillStyle = snow ? 'rgba(160,190,225,0.16)' : 'rgba(160,220,110,0.12)';
    ctx.beginPath(); ctx.ellipse(i * step + hash(i) * 20, T.gy[i] + 30 + hash(i + 1) * 120, 30 + hash(i + 2) * 30, 8 + hash(i + 3) * 6, -0.3, 0, Math.PI * 2); ctx.fill();
  }
  ctx.lineJoin = 'round';
  // wide soft bands that follow the slope, like mown meadow, deeper and darker as they go down
  ctx.save(); ctx.translate(0, 70); ctx.strokeStyle = `${C.band}0.1)`; ctx.lineWidth = 34; ctx.stroke(line); ctx.restore();
  ctx.save(); ctx.translate(0, 150); ctx.strokeStyle = `${C.deep}0.1)`; ctx.lineWidth = 50; ctx.stroke(line); ctx.restore();
  ctx.save(); ctx.translate(0, 250); ctx.strokeStyle = `${C.band}0.07)`; ctx.lineWidth = 40; ctx.stroke(line); ctx.restore();
  // stones half sunk in the grass, and little clumps of darker grass
  for (let i = Math.max(0, i0); i <= i1; i++) {
    const h = hash(i + 0.37);
    if (h < 0.09) {
      const x = i * step + hash(i + 4.1) * step, y = T.gy[i] + 34 + hash(i + 5.3) * 170, w = 5 + hash(i + 6.7) * 9;
      ctx.fillStyle = 'rgba(25,60,25,0.25)'; ctx.beginPath(); ctx.ellipse(x + 1, y + w * 0.35, w * 1.1, w * 0.35, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#a3a89a'; ctx.beginPath(); ctx.ellipse(x, y, w, w * 0.6, 0, Math.PI, Math.PI * 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c9cdbf'; ctx.beginPath(); ctx.ellipse(x - w * 0.25, y - w * 0.25, w * 0.45, w * 0.2, -0.2, 0, Math.PI * 2); ctx.fill();
    } else if (h < 0.3 && snow) {
      // a glint on the snow
      const x = i * step + hash(i + 8.9) * step, y = T.gy[i] + 26 + hash(i + 9.4) * 200, k = 2 + hash(i + 3.3) * 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(x - k, y); ctx.lineTo(x + k, y); ctx.moveTo(x, y - k); ctx.lineTo(x, y + k); ctx.stroke();
    } else if (h < 0.3) {
      const x = i * step + hash(i + 8.9) * step, y = T.gy[i] + 26 + hash(i + 9.4) * 200;
      ctx.strokeStyle = h < 0.2 ? 'rgba(40,95,40,0.45)' : 'rgba(170,225,120,0.35)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - 3, y); ctx.lineTo(x - 5, y - 5); ctx.moveTo(x, y); ctx.lineTo(x, y - 6); ctx.moveTo(x + 3, y); ctx.lineTo(x + 5, y - 5); ctx.stroke();
    }
  }
  ctx.translate(0, 10); ctx.strokeStyle = C.under; ctx.lineWidth = 16; ctx.stroke(line);
  ctx.restore();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = C.lip; ctx.lineWidth = 7; ctx.stroke(line);
  ctx.save(); ctx.translate(0, -1.5); ctx.strokeStyle = C.lit; ctx.lineWidth = 3.5; ctx.stroke(line); ctx.restore();
  if (snow) return; // no grass or flowers under the snow
  // grass tufts and flowers along the edge
  ctx.lineCap = 'round';
  for (let i = Math.max(0, i0); i < i1; i++) {
    const xa = i * step, ya = T.gy[i], xb = xa + step, yb = T.gy[i + 1];
    for (let k = 0; k < 3; k++) {
      const h = hash(i * 3 + k), t = hash(i * 3 + k + 0.5), x = xa + (xb - xa) * t, y = ya + (yb - ya) * t;
      if (h < 0.5) {
        // tufts of three to five blades, of different heights, swaying a little
        const tall = 0.7 + hash(i * 3 + k + 0.2) * 0.8, n = h < 0.15 ? 5 : 3;
        ctx.strokeStyle = h < 0.25 ? '#3f8a35' : '#8fd062'; ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let b = 0; b < n; b++) {
          const off = (b - (n - 1) / 2) * 2.6, lean = off * 0.7;
          ctx.moveTo(x + off, y + 1); ctx.lineTo(x + off + lean, y - (b === (n - 1) / 2 ? 8 : 5.5) * tall);
        }
        ctx.stroke();
      } else if (h < 0.58) artFlower(ctx, x, y, 'edelweiss');
      else if (h < 0.65) artFlower(ctx, x, y, 'gentian');
      else if (h < 0.7) artFlower(ctx, x, y, 'buttercup');
    }
  }
}

/** A few birds gliding far off, flapping now and then: three small flocks that drift past. */
function drawBirds(ctx: Ctx, camX: number, sb: number, W: number, time: number): void {
  ctx.strokeStyle = 'rgba(55,70,95,0.55)'; ctx.lineWidth = Math.max(1.2, 1.6 * sb); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let f = 0; f < 3; f++) {
    const period = 3200, fx = (((f * 1100 + time * 18 - camX * 0.04) % period) + period) % period - 300;
    const fy = 70 + hash(f + 20) * 110;
    for (let b = 0; b < 3 + f % 2; b++) {
      const x = (fx + b * 26 + hash(f * 9 + b) * 14) * sb, y = (fy + (b % 2) * 12 + Math.sin(time * 0.8 + b) * 4) * sb;
      if (x < -20 || x > W + 20) continue;
      const flap = Math.sin(time * 7 + f * 2 + b * 1.3), w = 6 * sb, d = (flap > 0.3 ? -3 : 2.2) * sb;
      ctx.beginPath(); ctx.moveTo(x - w, y + d); ctx.quadraticCurveTo(x - w * 0.4, y - 1.5 * sb, x, y + 1 * sb); ctx.quadraticCurveTo(x + w * 0.4, y - 1.5 * sb, x + w, y + d); ctx.stroke();
    }
  }
}

/** Draws the whole world for this frame. */
export function drawWorld(ctx: Ctx, v: View, cam: Camera, run: Run, fx: Fx, time: number, tr: (s: string) => string, ghost: Ghost | null = null, hat = ''): void {
  const { W, H, dpr } = v, S = v.S * cam.zoom;
  const viewW = W / S, viewH = H / S;
  const T = run.terrain, m = run.m;
  const theme: Theme = run.level?.night ? 'night' : run.level?.snow ? 'snow' : 'day';

  // the sky, the clouds and the mountains, in CSS pixels
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (theme === 'night') nightSky(ctx, W, H, time); else artSky(ctx, W, H, W * 0.8, H * 0.16);
  const sb = H / BACK_H;
  if (theme === 'night') ctx.globalAlpha = 0.18;
  for (let i = 0; i < 5; i++) {
    const period = 2600, x = (((i * 560 + hash(i) * 200 - cam.x * 0.02) % period) + period) % period - 200;
    ctx.save(); ctx.translate(x * sb, (60 + hash(i + 7) * 90) * sb); ctx.scale(sb * (0.7 + hash(i + 3) * 0.6), sb * (0.7 + hash(i + 3) * 0.6)); artCloud(ctx); ctx.restore();
  }
  ctx.globalAlpha = 1;
  if (theme !== 'night') drawBirds(ctx, cam.x, sb, W, time);
  backdrop.ensure(H, dpr, theme);
  backdrop.draw(ctx, v, cam.x, cam.y);

  // the world
  let sx = 0, sy = 0;
  if (fx.shake > 0) { sx = (Math.random() * 12 - 6) * fx.shake; sy = (Math.random() * 12 - 6) * fx.shake; }
  ctx.setTransform(dpr * S, 0, 0, dpr * S, (-cam.x + sx) * dpr * S, (-cam.y + sy) * dpr * S);

  const step = run.tune.terrain.step;
  const i0 = Math.max(0, Math.floor(cam.x / step) - 1);
  const i1 = Math.ceil((cam.x + viewW) / step) + 2;
  T.genTo(i1 * step);
  const inView = (x: number, pad: number): boolean => x > cam.x - pad && x < cam.x + viewW + pad;

  for (const d of T.deco) {
    if (!d.back || !inView(d.x, 50)) continue;
    ctx.save(); ctx.translate(d.x, T.groundAt(d.x) + 6); ctx.globalAlpha = 0.85; artFarFir(ctx, 64 * d.s, '#3f7048'); ctx.restore();
  }
  if (cam.x < 200) { ctx.save(); ctx.translate(-170, T.gy[0] + 2); ctx.scale(0.9, 0.9); artChalet(ctx, time); ctx.restore(); }

  drawSlope(ctx, run, i0, i1, Math.min(i0 * step, cam.x - 20), cam.y + viewH + 50, cam.y, theme);

  for (const b of T.barns) if (b.x1 > cam.x - 60 && b.x0 < cam.x + viewW + 60) drawBarnBack(ctx, run, b);
  for (const s of T.springs) if (inView(s.x, 120)) drawSpring(ctx, run, s);
  fx.drawGround(ctx);
  for (const p of T.potatoes) {
    if (p.got || !inView(p.fx ?? p.x, 20)) continue;
    ctx.save(); ctx.translate(p.fx ?? p.x, p.fy ?? T.groundAt(p.x) - p.dy); ctx.rotate((hash(p.x) - 0.5) * 0.8); ctx.scale(0.9, 0.9); artPotato(ctx); ctx.restore();
  }
  for (const u of T.powerups) {
    if (u.got || !inView(u.x, 40)) continue;
    ctx.save(); ctx.translate(u.x, T.groundAt(u.x) - u.dy + Math.sin(time * 4 + u.x * 0.01) * 4); artPowerBubble(ctx, u.t, time); ctx.restore();
  }
  if (run.level) {
    // the end of the level: the arch over a chequered line, then the feast
    if (inView(run.finishX, 140)) {
      ctx.save(); ctx.translate(run.finishX, T.groundAt(run.finishX));
      for (let c = 0; c < 2; c++) for (let r = 0; r < 3; r++) { ctx.fillStyle = (c + r) % 2 ? '#ffffff' : INK; ctx.fillRect(-6 + c * 6, -2 + r * 6, 6, 6); }
      artFinishArch(ctx, tr('ARRIVÉE'), time);
      ctx.restore();
    }
    if (inView(run.tableX, 220)) {
      ctx.save(); ctx.translate(run.tableX, T.groundAt(run.tableX)); friendsFeast(ctx, time, run.state === 'won', feastMood(levelStars(run))); ctx.restore();
    }
  }
  for (const o of T.obstacles) {
    if (!inView(o.x, 120)) continue;
    const def = run.tune.obstacles[o.t], bx = o.x + def.w / 2;
    ctx.save();
    ctx.translate(bx, T.groundAt(bx));
    if (o.t === 'cow' && o.react) { cowReaction(ctx, run, o.react, o.reactT ?? time, o.variant === 1, bx, time); ctx.restore(); continue; }
    if (o.t === 'herd') { drawHerd(ctx, run, o, bx, time); ctx.restore(); continue; }
    if (o.t === 'marmot') { drawMarmot(ctx, o, m.x, time, dx => T.groundAt(bx + dx) - T.groundAt(bx)); ctx.restore(); continue; }
    if (o.hit) ctx.rotate(Math.min(1.3, o.rot) * (o.t === 'rock' ? 0.3 : 1));
    if (o.t === 'rock') artRock(ctx);
    else if (o.t === 'fence') artFence(ctx);
    else if (o.t === 'tree') artFir(ctx);
    else artCow(ctx, o.variant === 1);
    ctx.restore();
  }

  // by night the mountain darkens, and only the lanterns light it up; the wheel stays bright
  if (theme === 'night') nightFall(ctx, run, cam.x, cam.y, viewW, viewH, time);
  if (ghost && run.state === 'play') drawGhost(ctx, ghost, run, tr);
  if (run.state !== 'dead') { wheelShadow(ctx, run); drawPlayer(ctx, run, time, hat); }
  for (const b of T.barns) if (b.x1 > cam.x - 60 && b.x0 < cam.x + viewW + 60) drawBarnFront(ctx, run, b);

  for (const d of T.deco) {
    if (d.back || !inView(d.x, 50)) continue;
    ctx.save(); ctx.translate(d.x, T.groundAt(d.x) + 40); artFarFir(ctx, 56 * d.s, theme === 'night' ? '#0c1d16' : theme === 'snow' ? '#24463a' : '#1f4a2a'); ctx.restore();
  }

  fx.draw(ctx, tr, cam.x + 150 / S, cam.x + viewW);

  // speed lines
  const sp = Math.hypot(m.vx, m.vy);
  if (run.state === 'play' && sp > 600) {
    ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.8, (sp - 600) / 900)})`; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const ly = m.y + Math.random() * 60 - 35, lx = m.x - 30 - Math.random() * 60;
      ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx - 30 - Math.random() * 40, ly - 8); ctx.stroke();
    }
  }
}

/** The player's best try at the level, a see-through wheel rolling alongside, its name over it. */
function drawGhost(ctx: Ctx, g: Ghost, run: Run, tr: (s: string) => string): void {
  const p = ghostAt(g, run.time);
  if (!p) return;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalAlpha = 0.38;
  artWheel(ctx, g.cheese, g.r, 1, 1, p.a);
  ctx.globalAlpha = 0.75;
  ctx.font = `14px ${DISPLAY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(42,59,82,0.8)';
  const label = tr(g.won ? 'Ton record' : 'Ton meilleur essai');
  ctx.strokeText(label, 0, -g.r - 14); ctx.fillStyle = '#ffffff'; ctx.fillText(label, 0, -g.r - 14);
  ctx.restore();
}

/** The night sky: deep blue, twinkling stars, a moon. */
function nightSky(ctx: Ctx, W: number, H: number, time: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#070d24'); g.addColorStop(0.55, '#16224a'); g.addColorStop(1, '#2e3866');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const x = hash(i + 0.11) * W, y = hash(i + 0.37) * H * 0.6, tw = 0.55 + 0.45 * Math.sin(time * (1 + hash(i) * 2) + i);
    ctx.fillStyle = `rgba(255,250,230,${0.35 + 0.6 * tw * hash(i + 0.7)})`;
    ctx.beginPath(); ctx.arc(x, y, 0.6 + hash(i + 0.9) * 1.3, 0, Math.PI * 2); ctx.fill();
  }
  const mx = W * 0.8, my = H * 0.17, r = H * 0.055;
  const glow = ctx.createRadialGradient(mx, my, r, mx, my, r * 5);
  glow.addColorStop(0, 'rgba(220,230,255,0.25)'); glow.addColorStop(1, 'rgba(220,230,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(mx - r * 5, my - r * 5, r * 10, r * 10);
  ctx.fillStyle = '#f4f1dc'; ctx.beginPath(); ctx.arc(mx, my, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(180,175,150,0.45)';
  for (const [dx, dy, k] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.35, 0.12]]) { ctx.beginPath(); ctx.arc(mx + dx * r, my + dy * r, k * r, 0, Math.PI * 2); ctx.fill(); }
}

/** Every LANTERN units along the slope, a lantern on a post (looks only). */
const LANTERN = 380;

/** Darkens the world in view, then lights the lanterns' pools of warm light on it. */
function nightFall(ctx: Ctx, run: Run, cx: number, cy: number, vw: number, vh: number, time: number): void {
  const T = run.terrain;
  ctx.fillStyle = 'rgba(8,14,40,0.55)'; ctx.fillRect(cx - 50, cy - 50, vw + 100, vh + 100);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let x = Math.floor((cx - 200) / LANTERN) * LANTERN + 200; x < cx + vw + 200; x += LANTERN) {
    const y = T.groundAt(x) - 62, flick = 1 + Math.sin(time * 11 + x) * 0.03 + Math.sin(time * 7.3 + x * 0.5) * 0.03;
    const g = ctx.createRadialGradient(x, y, 4, x, y, 190 * flick);
    g.addColorStop(0, 'rgba(255,190,90,0.55)'); g.addColorStop(0.35, 'rgba(255,150,60,0.22)'); g.addColorStop(1, 'rgba(255,140,50,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 190 * flick, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // the posts and lanterns themselves
  for (let x = Math.floor((cx - 200) / LANTERN) * LANTERN + 200; x < cx + vw + 200; x += LANTERN) {
    const gy = T.groundAt(x);
    ctx.fillStyle = '#3b2616'; ctx.fillRect(x - 2.5, gy - 60, 5, 60); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.strokeRect(x - 2.5, gy - 60, 5, 60);
    ctx.fillStyle = '#2a2a30'; ctx.fillRect(x - 7, gy - 74, 14, 3);
    ctx.fillStyle = '#ffd77a'; ctx.fillRect(x - 5, gy - 71, 10, 12); ctx.strokeStyle = '#2a2a30'; ctx.lineWidth = 2; ctx.strokeRect(x - 5, gy - 71, 10, 12);
    ctx.fillStyle = '#fff6d0'; ctx.beginPath(); ctx.arc(x, gy - 65, 2.2 + Math.sin(time * 13 + x) * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  // the wheel gives off a soft glow of its own, so it never gets lost in the dark
  const m = run.m, wg = ctx.createRadialGradient(m.x, m.y, m.r, m.x, m.y, m.r * 3.2);
  wg.addColorStop(0, 'rgba(255,220,120,0.3)'); wg.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = wg; ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 3.2, 0, Math.PI * 2); ctx.fill();
}

/** A herd crossing: three cows side by side, centred on bx; hit, they all rock and ring. */
function drawHerd(ctx: Ctx, run: Run, o: Obstacle, bx: number, time: number): void {
  const T = run.terrain, gap = 64;
  for (const k of [1, -1, 0]) {
    ctx.save();
    ctx.translate(k * gap, T.groundAt(bx + k * gap) - T.groundAt(bx));
    const spotted = ((o.variant ?? 0) + k + 2) % 2 === 1, s = k === 0 ? 1.04 : 0.96;
    ctx.scale(s, s);
    if (o.react) cowReaction(ctx, run, 'bell', (o.reactT ?? time) + k * 0.08, spotted, bx + k * gap, time);
    else { ctx.translate(0, -Math.abs(Math.sin(time * 3 + k)) * 1.5); artCow(ctx, spotted); }
    ctx.restore();
  }
}

/** A marmot's burrow: a mound with a hole; the marmot pops up as the wheel comes near, and topples when hit. */
function drawMarmot(ctx: Ctx, o: Obstacle, wheelX: number, time: number, ground: (dx: number) => number): void {
  // the mound follows the slope: its foot lies on the ground on both sides, the hole tilts with it
  const R = 24, tilt = Math.atan2(ground(R) - ground(-R), 2 * R);
  const xs = Array.from({ length: 13 }, (_, i) => -R + (i * 2 * R) / 12);
  ctx.beginPath();
  xs.forEach((x, i) => { const k = x / R, y = ground(x) - 9 * Math.sqrt(Math.max(0, 1 - k * k)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  for (let i = xs.length - 1; i >= 0; i--) ctx.lineTo(xs[i], ground(xs[i]) + 3);
  ctx.closePath();
  ctx.fillStyle = '#8a6a43'; ctx.fill();
  ctx.beginPath();
  xs.forEach((x, i) => { const k = x / R, y = ground(x) - 9 * Math.sqrt(Math.max(0, 1 - k * k)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.stroke();
  const holeY = -6;
  ctx.fillStyle = '#2b1c12'; ctx.beginPath(); ctx.ellipse(0, holeY, 10, 3.4, tilt, 0, Math.PI * 2); ctx.fill();
  const d = o.x - wheelX, up = o.hit ? 1 : Math.max(0, Math.min(1, (480 - d) / 140));
  if (up <= 0) return;
  ctx.save();
  // it comes out of the hole: hidden below the hole's tilted line
  ctx.translate(0, holeY); ctx.rotate(tilt); ctx.beginPath(); ctx.rect(-40, -90, 80, 90); ctx.rotate(-tilt); ctx.translate(0, -holeY); ctx.clip();
  ctx.translate(0, holeY + 2);
  ctx.translate(0, (1 - up) * 30);
  if (o.hit) { ctx.translate(0, -2); ctx.rotate(Math.min(1.3, o.rot) * 0.9); }
  const bob = o.hit ? 0 : Math.sin(time * 9) * 1;
  // body
  ctx.fillStyle = '#a07445';
  ctx.beginPath(); ctx.ellipse(0, -14 + bob, 9, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#d8b88a'; ctx.beginPath(); ctx.ellipse(0, -10 + bob, 5.5, 9, 0, 0, Math.PI * 2); ctx.fill();
  // head, ears, eyes, teeth
  ctx.fillStyle = '#a07445'; ctx.beginPath(); ctx.ellipse(0, -30 + bob, 8, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 6, -36 + bob, 2.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = INK;
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(sx * 3, -32 + bob, o.hit ? 0.8 : 1.4, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.ellipse(0, -28 + bob, 2, 1.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(-1.6, -26.6 + bob, 3.2, 3); ctx.strokeStyle = INK; ctx.lineWidth = 0.8; ctx.strokeRect(-1.6, -26.6 + bob, 3.2, 3);
  // little paws up at its chest, on the lookout
  ctx.fillStyle = '#8a5f35'; for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 4, -18 + bob, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
  // the whistle, just as it pops out
  if (!o.hit && up > 0 && up < 1) {
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(-6, -34, 10 + i * 6, Math.PI * 1.1, Math.PI * 1.45); ctx.stroke(); }
  }
}

/** A wooden sled set on the lip of a kicker, its front curling up: the springboard. */
function drawSpring(ctx: Ctx, run: Run, s: Spring): void {
  const T = run.terrain, x1 = s.x, x0 = s.x - 70;
  const y0 = T.groundAt(x0), y1 = T.groundAt(x1);
  ctx.save(); ctx.translate(x0, y0); ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  const L = Math.hypot(x1 - x0, y1 - y0);
  // the runners, curling up at the front
  ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(L - 6, -2); ctx.quadraticCurveTo(L + 10, -2, L + 6, -20); ctx.stroke();
  ctx.strokeStyle = '#d52b1e'; ctx.lineWidth = 3.2; ctx.stroke();
  // the slats
  for (let x = 10; x < L - 4; x += 12) { ctx.fillStyle = '#c98b4a'; ctx.fillRect(x, -14, 9, 8); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.strokeRect(x, -14, 9, 8); }
  ctx.fillStyle = '#e2a866'; ctx.beginPath(); ctx.moveTo(L - 4, -14); ctx.quadraticCurveTo(L + 8, -14, L + 4, -28); ctx.lineTo(L - 2, -26); ctx.quadraticCurveTo(L + 2, -16, L - 8, -6); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (let x = 14; x < L; x += 24) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, -6); ctx.lineTo(x, -2); ctx.stroke(); }
  ctx.restore();
}

/** A barn the wheel rolls through, seen cut open: its back wall and shelves (behind the wheel). */
function drawBarnBack(ctx: Ctx, run: Run, b: Barn): void {
  const T = run.terrain, n = 12, pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const x = b.x0 + (b.x1 - b.x0) * i / n; pts.push([x, T.groundAt(x)]); }
  // the back wall, planks of wood
  ctx.beginPath(); ctx.moveTo(b.x0, pts[0][1]);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  for (let i = n; i >= 0; i--) ctx.lineTo(pts[i][0], pts[i][1] - b.h);
  ctx.closePath();
  ctx.fillStyle = '#6e4326'; ctx.fill();
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(40,20,10,0.45)'; ctx.lineWidth = 2;
  for (let x = b.x0 + 18; x < b.x1; x += 18) { const y = T.groundAt(x); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - b.h); ctx.stroke(); }
  // light from the door
  const g = ctx.createLinearGradient(b.x0, 0, b.x0 + 140, 0); g.addColorStop(0, 'rgba(255,230,170,0.35)'); g.addColorStop(1, 'rgba(255,230,170,0)');
  ctx.fillStyle = g; ctx.fillRect(b.x0, pts[0][1] - b.h - 10, 160, b.h + 20);
  ctx.restore();
  // the shelves, under the rows of potatoes, and a few hay bales on the floor
  for (const dy of [30, 78]) {
    ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'butt';
    ctx.beginPath(); for (let i = 0; i <= n; i++) { const [x, y] = pts[i]; if (i) ctx.lineTo(x, y - dy + 13); else ctx.moveTo(x + 30, y - dy + 13); } ctx.stroke();
    ctx.strokeStyle = '#b07a45'; ctx.lineWidth = 3; ctx.stroke();
  }
  for (const k of [0.08, 0.9]) {
    const x = b.x0 + (b.x1 - b.x0) * k, y = T.groundAt(x);
    ctx.fillStyle = '#e8c766'; ctx.fillRect(x - 14, y - 16, 28, 16); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.strokeRect(x - 14, y - 16, 28, 16);
    ctx.strokeStyle = '#b8932f'; ctx.beginPath(); ctx.moveTo(x - 14, y - 8); ctx.lineTo(x + 14, y - 8); ctx.stroke();
  }
}

/** The barn's posts and roof, in front of the wheel. */
function drawBarnFront(ctx: Ctx, run: Run, b: Barn): void {
  const T = run.terrain, n = 12, y0 = T.groundAt(b.x0), y1 = T.groundAt(b.x1);
  // the roof: a thick eave along the ceiling, then the gable
  const top: [number, number][] = [];
  for (let i = 0; i <= n; i++) { const x = b.x0 + (b.x1 - b.x0) * i / n; top.push([x, T.groundAt(x) - b.h]); }
  ctx.beginPath(); ctx.moveTo(b.x0 - 24, top[0][1] + 2);
  for (const [x, y] of top) ctx.lineTo(x, y);
  ctx.lineTo(b.x1 + 24, top[n][1] + 2);
  const ridge = (top[0][1] + top[n][1]) / 2 - 70;
  ctx.lineTo((b.x0 + b.x1) / 2, ridge); ctx.closePath();
  ctx.fillStyle = '#9a5a2f'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
  // planks on the gable, and the eave beam
  ctx.save(); ctx.clip();
  ctx.strokeStyle = 'rgba(60,30,10,0.35)'; ctx.lineWidth = 2;
  for (let x = b.x0; x < b.x1; x += 16) { ctx.beginPath(); ctx.moveTo(x, ridge); ctx.lineTo(x, top[0][1] + 10); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(b.x0 - 30, top[0][1] - 2); for (const [x, y] of top) ctx.lineTo(x, y - 9); ctx.lineTo(b.x1 + 30, top[n][1] - 2);
  ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.stroke(); ctx.strokeStyle = '#7a3d1d'; ctx.lineWidth = 8; ctx.stroke();
  // a round hay-loft window with a heart
  const cx = (b.x0 + b.x1) / 2, cy = ridge + 34;
  ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fillStyle = '#3a2316'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#d52b1e'; ctx.beginPath(); ctx.moveTo(cx, cy + 6); ctx.bezierCurveTo(cx - 11, cy - 2, cx - 4, cy - 9, cx, cy - 3); ctx.bezierCurveTo(cx + 4, cy - 9, cx + 11, cy - 2, cx, cy + 6); ctx.fill();
  // the corner posts
  for (const [x, y] of [[b.x0, y0], [b.x1, y1]] as const) {
    ctx.fillStyle = '#7a4a26'; ctx.fillRect(x - 6, y - b.h, 12, b.h); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x - 6, y - b.h, 12, b.h);
  }
}

/** The stars the level is giving, as the wheel reaches the feast. */
export function levelStars(run: Run): number {
  return starsFor({ won: true, potatoes: run.stats.potatoes, total: run.potatoTotal, hits: run.stats.hits });
}

/** A cow that was hit, at its foot (bx), taking it its own way. */
function cowReaction(ctx: Ctx, run: Run, react: CowReaction, reactT: number, spotted: boolean, bx: number, time: number): void {
  const t = time - reactT;
  if (react === 'flee') {
    // it turns round and trots off down the slope, bobbing
    const dx = Math.min(t, 6) * 240, T = run.terrain;
    ctx.translate(dx, T.groundAt(bx + dx) - T.groundAt(bx) - Math.abs(Math.sin(t * 14)) * 5);
    ctx.scale(-1, 1);
    artCow(ctx, spotted);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const y = -40 + i * 11; ctx.beginPath(); ctx.moveTo(48 + i * 4, y); ctx.lineTo(66 + i * 6, y); ctx.stroke(); }
  } else if (react === 'kick') {
    // the hind legs fly up twice, pivoting on the front feet; a puff of anger over its head
    const k = t < 1 ? Math.max(0, Math.sin(t * Math.PI * 2)) : 0;
    ctx.translate(-22, 0); ctx.rotate(-0.38 * k); ctx.translate(22, 0);
    artCow(ctx, spotted);
    if (k > 0.3) {
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const a = -0.6 + i * 0.45; ctx.beginPath(); ctx.moveTo(44 + Math.cos(a) * 8, -12 + Math.sin(a) * 8); ctx.lineTo(44 + Math.cos(a) * 18, -12 + Math.sin(a) * 18); ctx.stroke(); }
    }
    if (t < 1.6) {
      // the comic-book anger mark: four bent strokes round a cross
      const sc = 1 + Math.sin(t * 12) * 0.12;
      ctx.save(); ctx.translate(-30, -78); ctx.scale(sc, sc);
      ctx.strokeStyle = '#e8432f'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.beginPath(); ctx.moveTo(2.5, -8); ctx.quadraticCurveTo(2.5, -2.5, 8, -2.5); ctx.stroke(); }
      ctx.restore();
    }
  } else {
    // it rocks on its feet, and the bell rings out
    const k = Math.exp(-t * 2.2);
    ctx.rotate(Math.sin(t * 16) * 0.08 * k);
    artCow(ctx, spotted);
    for (let i = 0; i < 3; i++) {
      const p = (t * 1.6 + i / 3) % 1;
      if (t > 2.5) break;
      ctx.strokeStyle = `rgba(255,226,120,${(1 - p) * 0.9})`; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(-27, -16, 8 + p * 26, Math.PI * 0.55, Math.PI * 1.25); ctx.stroke();
    }
  }
}

/** The wheel melting under the turbo: a golden, glistening face and drops hanging under it; k fades it out. */
function meltingWheel(ctx: Ctx, r: number, time: number, k: number): void {
  ctx.save();
  ctx.globalAlpha = k;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2);
  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, 'rgba(255,240,170,0.55)'); g.addColorStop(0.6, 'rgba(255,200,60,0.4)'); g.addColorStop(1, 'rgba(230,150,30,0.55)');
  ctx.fillStyle = g; ctx.fill();
  // soft drops of melted cheese, swept back off the rim behind the wheel and smearing into the trail
  // (no outline, so they read as cheese, not as legs)
  for (let i = 0; i < 3; i++) {
    const a = Math.PI * (0.62 + i * 0.1), k = (Math.sin(time * 7 + i * 2.3) + 1) / 2;
    const len = r * (0.18 + 0.22 * k), w = r * (0.16 - i * 0.025);
    ctx.save(); ctx.rotate(a); ctx.translate(r - 1.5, 0); ctx.rotate(0.55); // pointing out and back
    const g = ctx.createLinearGradient(0, 0, len + w, 0);
    g.addColorStop(0, 'rgba(255,201,60,0.95)'); g.addColorStop(1, 'rgba(255,214,90,0.85)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-w * 0.3, -w); ctx.quadraticCurveTo(len * 0.6, -w * 0.8, len, 0);
    ctx.arc(len, 0, w * 0.75, -Math.PI / 2, Math.PI / 2); ctx.quadraticCurveTo(len * 0.6, w * 0.8, -w * 0.3, w); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(len + w * 0.1, -w * 0.3, w * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // a glint going round
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, r * 0.78, time * 3, time * 3 + 0.7); ctx.stroke();
  ctx.restore();
}

/** The wheel's shadow on the ground under it: smaller and fainter the higher it flies. */
function wheelShadow(ctx: Ctx, run: Run): void {
  const m = run.m, T = run.terrain, gy = T.groundAt(m.x), above = gy - (m.y + m.r);
  const k = Math.max(0, 1 - Math.max(0, above) / 260);
  if (k <= 0) return;
  const tilt = Math.atan2(T.groundAt(m.x + 10) - T.groundAt(m.x - 10), 20);
  ctx.save(); ctx.translate(m.x, gy + 1); ctx.rotate(tilt);
  ctx.fillStyle = `rgba(25,50,20,${0.28 * k})`;
  ctx.beginPath(); ctx.ellipse(0, 0, m.r * (0.5 + 0.45 * k), m.r * 0.2 * (0.6 + 0.4 * k), 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** The wheel, with what its bonuses add: the pan's ring, the magnet's waves, the turbo's flames. */
function drawPlayer(ctx: Ctx, run: Run, time: number, hat: string): void {
  const m = run.m;
  ctx.save();
  ctx.translate(m.x, m.y);
  if (run.turbo > 0) {
    // a trail of hot, golden cheese behind the melting wheel
    for (let i = 0; i < 6; i++) {
      const k = (time * 8 + i) % 6 / 6;
      ctx.fillStyle = `rgba(255,${210 - 70 * k | 0},${80 - 60 * k | 0},${0.6 * (1 - k)})`;
      ctx.beginPath(); ctx.arc(-m.r * 0.6 - k * 50, Math.sin(i * 2 + time * 20) * 6, m.r * (0.8 - k * 0.5), 0, Math.PI * 2); ctx.fill();
    }
  }
  if (run.magnet > 0) {
    const k = (time * 1.5) % 1;
    ctx.strokeStyle = `rgba(255,106,90,${0.6 * (1 - k) * Math.min(1, run.magnet)})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, 0, m.r + 8 + k * 50, 0, Math.PI * 2); ctx.stroke();
  }
  if (m.inv > 0 && Math.floor(m.inv * 20) % 2) ctx.globalAlpha = 0.5;
  artWheel(ctx, run.cheese.id, m.r, m.portions, m.maxPortions, m.a);
  if (hat) artAccessory(ctx, hat, m.r);
  ctx.globalAlpha = 1;
  if (run.shield) {
    ctx.strokeStyle = 'rgba(255,211,90,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, m.r + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.save(); ctx.translate(0, -m.r - 16); ctx.scale(0.6, 0.6); artPowerIcon(ctx, 'shield'); ctx.restore();
  }
  if (run.turbo > 0) meltingWheel(ctx, m.r, time, Math.min(1, run.turbo * 2));
  ctx.restore();
}
