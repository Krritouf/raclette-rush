// The mountain: a ground line made one step at a time as the camera moves forward, with the
// obstacles, potatoes, bonuses and background trees along it. Built from the seeded Rng only, so a
// seed always gives the same mountain, however early or late the rest of the game asks for it.

import { makeRng, pick, range, weighted, type Rng } from './rng';
import type { ExtraType, LevelTerrain, ObstacleType, PowerType, Tune } from './types';

/** An obstacle on the slope; x is its left edge. */
export interface Obstacle {
  x: number;
  t: ObstacleType;
  /** The wheel hit it (or smashed it with the turbo). */
  hit: boolean;
  /** The wheel went past it cleanly. */
  passed: boolean;
  /** How far it has toppled after a hit, 0..1.3 (looks only). */
  rot: number;
  /** Which look: the cows take turns, 0 the black Hérens, 1 the spotted one. */
  variant?: number;
  /** How a cow takes a hit, and when (in the game's clock): a kick, running off, or a swinging bell (looks only). */
  react?: CowReaction;
  reactT?: number;
  /** A marmot whistled as the wheel came near (sound only). */
  whistled?: boolean;
}

/** How a cow takes a hit. */
export type CowReaction = 'kick' | 'flee' | 'bell';

/** A potato floating dy above the ground; once the magnet pulls it, it moves freely at fx, fy. */
export interface Potato { x: number; dy: number; got: boolean; fx?: number; fy?: number }

/** A bonus floating dy above the ground. */
export interface PowerUp { x: number; dy: number; t: PowerType; got: boolean }

/** A springboard at the lip of a kicker (x): it throws the wheel up at `boost`. */
export interface Spring { x: number; boost: number }

/** A barn from x0 to x1 that the wheel rolls through, its door `h` high above the ground. */
export interface Barn { x0: number; x1: number; h: number }

/** A background (back) or foreground tree, with no collision. */
export interface Deco { x: number; s: number; back: boolean }

type Feature = 'normal' | 'kicker' | 'cliff' | 'flat';

/** The mountain of one run. */
export class Terrain {
  /** Ground heights, one every tune.terrain.step units. */
  readonly gy: number[];
  obstacles: Obstacle[] = [];
  potatoes: Potato[] = [];
  powerups: PowerUp[] = [];
  deco: Deco[] = [];
  /** Where the ground throws the wheel in the air: the lip of each kicker and the edge of each cliff. */
  launches: number[] = [];
  springs: Spring[] = [];
  barns: Barn[] = [];

  private genX = 0;
  private slope = 0.3;
  private target = 0.3;
  private feat: Feature = 'normal';
  private featLeft = 30;
  private cows = 0;
  private lastLaunch = -1e9;
  private nextObsX: number;
  private nextPotX: number;
  private nextPowX: number;
  private scripted: { x: number; t: ObstacleType }[];
  private readonly decoRng: Rng;
  /** The extras' own stream: a mountain without extras is the same as before they came. */
  private readonly extraRng: Rng;
  /** The kicker being built ends in a springboard. */
  private spring = false;

  /**
   * @param tune the game's values
   * @param rng the gameplay stream, from the run's seed
   * @param tutorial the first run: a calm slope with the tutorial's three obstacles placed by hand
   * @param level an Adventure level: its own obstacles and difficulty, and a finish line followed by
   *   a flat run-out for the feast; null for the endless Quick Game
   */
  constructor(private readonly tune: Tune, private readonly rng: Rng, private readonly tutorial = false,
    private readonly level: LevelTerrain | null = null) {
    this.gy = [tune.terrain.startY];
    const sp = tune.spawn;
    this.scripted = tutorial ? tune.tutorial.obstacles.map(([x, t]) => ({ x: Number(x), t: t as ObstacleType })) : [];
    this.nextObsX = tutorial ? tune.tutorial.end : sp.firstObstacle;
    this.nextPotX = sp.firstPotato;
    this.nextPowX = tutorial ? Math.max(sp.firstPower, tune.tutorial.end + 400) : sp.firstPower;
    // The trees in the background have their own stream: changing the scenery never moves an obstacle.
    this.decoRng = makeRng(Math.floor(rng() * 4294967296));
    this.extraRng = makeRng((Math.floor(this.decoRng() * 4294967296) ^ 0x9e3779b9) >>> 0);
  }

  /** True when an extra comes here: the level holds it (or the Quick Game has come far enough), and the draw says so. */
  private extra(kind: ExtraType, x: number): boolean {
    const e = this.tune.extras[kind];
    if (this.tutorial && x < this.tune.tutorial.end + 400) return false;
    const on = this.level ? !!this.level.def.extras?.includes(kind) : x >= e.from;
    // a level is short: what it holds comes twice as often as in a Quick Game
    return on && this.extraRng() < Math.min(1, e.chance * (this.level ? 2 : 1));
  }

  /** How far the ground is built. */
  get builtTo(): number { return this.genX; }

  /** Builds the ground up to x (and a little beyond). */
  genTo(x: number): void {
    const T = this.tune, step = T.terrain.step, sp = T.spawn, r = this.rng;
    while (this.genX <= x + step * 2) {
      const d = this.genX;
      const diff = this.level ? this.level.def.difficulty : Math.min(1, d / T.terrain.difficultyDistance);
      const end = this.level ? this.level.finishX : Infinity;
      const calm = d < T.terrain.calmUntil || (this.tutorial && d < T.tutorial.end);
      let y = this.gy[this.gy.length - 1];
      // the run-up to the next obstacle: no new kicker or cliff, and below
      const runUp = d >= this.nextObsX - sp.runUp && d < this.nextObsX + step * 2;
      if (d >= end - T.finish.approach) {
        // the end of a level: the slope eases off before the line, then lies flat for the feast
        this.feat = d >= end ? 'flat' : 'normal'; this.featLeft = 1; this.target = d >= end ? 0 : 0.15;
      } else if (this.featLeft <= 0) {
        const f = this.level ? this.level.def.features : T.terrain.features;
        const p = r();
        const landing = d - this.lastLaunch < sp.landingZone;
        if (calm) { this.feat = 'normal'; this.featLeft = 10; if (this.tutorial) this.target = 0.28; }
        else if (runUp) { this.feat = 'normal'; this.featLeft = 4; }
        else if (landing) { this.feat = 'normal'; this.featLeft = 6; }
        else if (p < f.normal) { this.feat = 'normal'; this.featLeft = Math.floor(range(r, 12, 35)); this.target = range(r, 0.22, 0.5 + 0.25 * diff); }
        else if (p < f.normal + f.kicker && this.feat !== 'flat') {
          this.feat = 'kicker'; this.featLeft = Math.floor(range(r, 4, 7));
          this.spring = d < end - 3000 && this.extra('springboard', d);
        }
        else if (p < f.normal + f.kicker + f.cliff) { this.feat = 'cliff'; this.featLeft = 1; }
        else {
          this.feat = 'flat'; this.featLeft = Math.floor(range(r, 8, 18)); this.target = range(r, 0.02, 0.1);
          if (!calm && d < end - 1500 && this.extra('barn', d)) this.buildBarn(d);
        }
      }
      if (this.feat === 'kicker') this.slope += (-0.45 - this.slope) * 0.5;
      else if (this.feat === 'cliff') { y += range(r, T.terrain.cliffMin, T.terrain.cliffMax + T.terrain.cliffMaxHard * diff); this.slope = this.target; }
      else if (d >= end) this.slope += (0 - this.slope) * 0.15;
      else if (runUp && this.feat === 'normal') {
        // smooth, and never steeper: a slope that falls away would throw the wheel in the air
        this.target = Math.min(this.target, this.slope);
        this.slope += (this.target - this.slope) * 0.2;
      }
      else this.slope += (this.target - this.slope) * 0.2 + range(r, -0.06, 0.06);
      if (this.feat === 'kicker' && this.featLeft === 1) this.target = range(r, 0.3, 0.55);
      y += this.slope * step;
      this.featLeft--;
      this.gy.push(y);
      this.genX += step;
      const nx = this.genX;
      if ((this.feat === 'kicker' && this.featLeft === 0) || this.feat === 'cliff') { this.launches.push(nx); this.lastLaunch = nx; }
      if (this.feat === 'kicker' && this.featLeft === 0 && this.spring) { this.spring = false; this.buildSpring(nx, y); }

      // the tutorial's obstacles, placed by hand
      while (this.scripted.length && nx >= this.scripted[0].x) {
        const s = this.scripted.shift()!;
        this.obstacles.push({ x: s.x, t: s.t, hit: false, passed: false, rot: 0 });
      }
      // obstacles: only on a steady slope, never on a kicker or a cliff edge, and never where a wheel
      // thrown by the last kicker or cliff may still be in the air (it could not jump)
      const open = nx < end - T.finish.clearBefore; // nothing to dodge or pick up near the line
      if (open && nx > this.nextObsX && (this.feat === 'normal' || this.feat === 'flat') && this.featLeft > 3 && nx - this.lastLaunch >= sp.landingZone) {
        const types = this.level ? this.level.def.obstacles : (sp.pools.find(p => nx < p.until) ?? sp.pools[sp.pools.length - 1]).types;
        let t = pick(r, types) as ObstacleType;
        // a herd takes a cow's place where the slope stays even long enough; a marmot, a rock's
        if (t === 'cow' && this.featLeft > 12 && this.extra('herd', nx)) t = 'herd';
        else if (t === 'rock' && this.extra('marmot', nx)) t = 'marmot';
        this.obstacles.push({ x: nx, t, hit: false, passed: false, rot: 0, variant: t === 'cow' || t === 'herd' ? this.cows++ % 2 : 0 });
        const [g0, g1] = this.level ? this.level.def.gap : [sp.gapMin - sp.gapMinDrop * diff, sp.gapMax - sp.gapMaxDrop * diff];
        const least = t === 'tree' || t === 'cow' || t === 'herd' ? sp.minGapAfterTall : sp.minGapAfterShort;
        this.nextObsX = nx + Math.max(least, range(r, g0, g1)) + (t === 'herd' ? T.obstacles.herd.w : 0);
      }
      // potatoes, in an arc, sometimes high up
      if (open && nx > this.nextPotX && this.feat !== 'cliff') {
        const n = Math.floor(range(r, sp.potatoRowMin, sp.potatoRowMax)), high = r() < sp.potatoHighChance;
        for (let i = 0; i < n; i++) {
          const arc = Math.sin(i / Math.max(1, n - 1) * Math.PI);
          this.potatoes.push({ x: nx + i * sp.potatoSpacing, dy: (high ? 90 : 40) + arc * (high ? 40 : 20), got: false });
        }
        this.nextPotX = nx + range(r, sp.potatoGapMin, sp.potatoGapMax);
      }
      // bonuses
      if (open && nx > this.nextPowX && this.feat !== 'cliff') {
        this.powerups.push({ x: nx, dy: 70, t: weighted(r, T.powers.weights), got: false });
        this.nextPowX = nx + range(r, sp.powerGapMin, sp.powerGapMax);
      }
      // scenery
      const dr = this.decoRng;
      if (dr() < 0.12) this.deco.push({ x: nx + range(dr, -10, 10), s: range(dr, 0.5, 1.1), back: dr() < 0.5 });
    }
  }

  /** A springboard at the lip x (ground y): a long calm slope after it, and potatoes along the flight. */
  private buildSpring(x: number, y: number): void {
    const S = this.tune.extras.springboard, g = this.tune.physics.gravity;
    this.springs.push({ x, boost: S.boost });
    this.lastLaunch = x + S.landing;
    // an arc of potatoes where a wheel at a common speed flies
    if (x < (this.level ? this.level.finishX : Infinity) - this.tune.finish.clearBefore - 1200) {
      for (let i = 0; i < 8; i++) {
        const t = 0.16 + i * 0.12, px = x + 620 * t, py = y - 20 - (S.boost * t - 0.5 * g * t * t);
        this.potatoes.push({ x: px, dy: 0, got: false, fx: px, fy: py });
      }
      this.nextPotX = Math.max(this.nextPotX, x + 1200);
    }
  }

  /** A barn on the flat stretch starting at d: no obstacle, potato row or bonus in it, potatoes on its shelves. */
  private buildBarn(d: number): void {
    const B = this.tune.extras.barn, step = this.tune.terrain.step;
    const x0 = d + 60, x1 = x0 + B.length;
    this.featLeft = Math.max(this.featLeft, Math.ceil((B.length + 140) / step));
    this.target = 0.03;
    this.barns.push({ x0, x1, h: B.height });
    this.nextObsX = Math.max(this.nextObsX, x1 + this.tune.spawn.minGapAfterShort);
    for (let x = x0 + 50, k = 0; x < x1 - 30; x += 38, k++) this.potatoes.push({ x, dy: k % 2 ? 78 : 30, got: false });
    this.nextPotX = Math.max(this.nextPotX, x1 + 200);
    this.nextPowX = Math.max(this.nextPowX, x1 + 300);
  }

  /** The barn over x, if any. */
  barnAt(x: number): Barn | null {
    for (const b of this.barns) if (x >= b.x0 && x <= b.x1) return b;
    return null;
  }

  /** The ground's height under x. */
  groundAt(x: number): number {
    if (x < 0) x = 0;
    this.genTo(x);
    const step = this.tune.terrain.step;
    const fi = x / step, i = Math.floor(fi), t = fi - i;
    return this.gy[i] + (this.gy[i + 1] - this.gy[i]) * t;
  }

  /** The ground's slope under x (positive: going down to the right). */
  slopeAt(x: number): number {
    return (this.groundAt(x + 4) - this.groundAt(x - 4)) / 8;
  }

  /** Forgets what lies well behind xMin, so a long run keeps short lists. */
  prune(xMin: number): void {
    if (this.obstacles.length > 60) this.obstacles = this.obstacles.filter(o => o.x > xMin);
    if (this.potatoes.length > 120) this.potatoes = this.potatoes.filter(p => p.x > xMin);
    if (this.powerups.length > 20) this.powerups = this.powerups.filter(p => p.x > xMin);
    if (this.deco.length > 200) this.deco = this.deco.filter(d => d.x > xMin - 200);
  }
}
