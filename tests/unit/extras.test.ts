import { describe, expect, it } from 'vitest';
import levelsData from '../../data/levels.json';
import { makeRng } from '../../src/game/rng';
import { Run } from '../../src/game/run';
import { Terrain } from '../../src/game/terrain';
import type { LevelDef } from '../../src/game/types';
import { DT, TUNE, VALAIS, emptySlope, launched, placeObstacle, steps } from './fixtures';

const LEVELS: LevelDef[] = levelsData;

/** A Quick Game's mountain, built far. */
const quick = (seed: number): Terrain => { const t = new Terrain(TUNE, makeRng(seed), false); t.genTo(40000); return t; };

describe('the extras on the mountain', () => {
  it('come in a Quick Game once it has gone far enough, the same way for the same seed', () => {
    const a = quick(4), b = quick(4);
    expect(a.springs).toEqual(b.springs);
    expect(a.barns).toEqual(b.barns);
    for (const kind of ['herd', 'marmot'] as const) {
      const first = a.obstacles.find(o => o.t === kind);
      expect(first, kind).toBeDefined();
      expect(first!.x).toBeGreaterThanOrEqual(TUNE.extras[kind].from);
    }
    expect(a.springs.length).toBeGreaterThan(0);
    expect(a.barns.length).toBeGreaterThan(0);
  });

  it('leave a level that holds none of them as it was', () => {
    const lv = LEVELS[1];
    expect(lv.extras).toBeUndefined();
    const r = new Run(TUNE, VALAIS, 0, false, lv);
    expect(r.terrain.springs).toEqual([]);
    expect(r.terrain.barns).toEqual([]);
    expect(r.terrain.obstacles.some(o => o.t === 'herd' || o.t === 'marmot')).toBe(false);
  });

  it('come in every level that lists them', () => {
    for (const lv of LEVELS) {
      const T = new Run(TUNE, VALAIS, 0, false, lv).terrain;
      const count: Record<string, number> = { herd: T.obstacles.filter(o => o.t === 'herd').length,
        marmot: T.obstacles.filter(o => o.t === 'marmot').length, barn: T.barns.length, springboard: T.springs.length };
      for (const e of lv.extras ?? []) expect(count[e], `${lv.name}: ${e}`).toBeGreaterThan(0);
    }
  });

  it('keep a barn free of obstacles, with potatoes on its shelves', () => {
    for (const seed of [4, 5, 6]) {
      const t = quick(seed);
      for (const b of t.barns) {
        expect(t.obstacles.filter(o => o.x + TUNE.obstacles[o.t].w > b.x0 && o.x < b.x1)).toEqual([]);
        expect(t.potatoes.filter(p => p.x > b.x0 && p.x < b.x1).length).toBeGreaterThan(4);
      }
    }
  });

  it('leave a long calm slope after a springboard', () => {
    for (const seed of [4, 5, 6]) {
      const t = quick(seed);
      const zone = TUNE.spawn.landingZone + TUNE.extras.springboard.landing;
      for (const s of t.springs) expect(t.obstacles.filter(o => o.x > s.x && o.x - s.x < zone)).toEqual([]);
    }
  });
});

describe('the extras in a run', () => {
  /** A launched run on a slope with nothing on it, rolling for half a second. */
  const rolling = (): Run => { const r = launched(); emptySlope(r); r.terrain.springs.length = 0; r.terrain.barns.length = 0; steps(r, 30); return r; };

  it('a springboard throws the wheel far higher than a jump', () => {
    const r = rolling();
    r.terrain.springs.push({ x: r.m.x + 30, boost: TUNE.extras.springboard.boost });
    let top = r.m.y;
    for (let i = 0; i < 90; i++) { steps(r, 1); top = Math.min(top, r.m.y - r.terrain.groundAt(r.m.x)); }
    expect(r.drain().map(e => e.type)).toContain('spring');
    const jump = (TUNE.physics.jump ** 2) / (2 * TUNE.physics.gravity);
    expect(-top).toBeGreaterThan(jump * 1.4);
  });

  it('in a barn, a jump bumps into the ceiling', () => {
    const r = rolling(), h = TUNE.extras.barn.height;
    r.terrain.barns.push({ x0: r.m.x - 50, x1: r.m.x + 2000, h });
    steps(r, 2);
    r.press(); steps(r, 40); r.release();
    expect(r.drain().map(e => e.type)).toContain('bonk');
    // never above the ceiling
    expect(r.m.y - r.m.r).toBeGreaterThanOrEqual(r.terrain.groundAt(r.m.x) - h - 1);
  });

  it('a wheel coming over a barn rolls on its roof', () => {
    const r = rolling(), h = TUNE.extras.barn.height;
    r.terrain.barns.push({ x0: r.m.x + 20, x1: r.m.x + 2000, h });
    r.m.y = r.terrain.groundAt(r.m.x) - h - 60; r.m.vy = 0; // above the roof, just before it
    steps(r, 40);
    const roof = r.terrain.groundAt(r.m.x) - h - 18;
    expect(Math.abs(r.m.y + r.m.r - roof)).toBeLessThan(3);
    expect(r.m.grounded).toBe(true);
  });

  it('a herd costs one slice and bounces the wheel up off its backs', () => {
    const r = rolling();
    placeObstacle(r, 'herd', 40);
    const before = r.m.portions;
    let hit = false;
    for (let i = 0; i < 30 && !hit; i++) { steps(r, 1); hit = r.drain().some(e => e.type === 'hit'); }
    expect(hit).toBe(true);
    expect(r.m.portions).toBe(before - 1);
    expect(r.m.vy).toBeLessThan(-TUNE.hits.knockUp * 1.5);
  });

  it('a marmot is hit like a rock', () => {
    const r = rolling();
    placeObstacle(r, 'marmot', 30);
    steps(r, 20);
    expect(r.m.portions).toBe(VALAIS.portions - 1);
    expect(r.lastHit).toBe('marmot');
  });

  it('on snow, a jump floats longer; rolling, the wheel keeps to the ground as usual', () => {
    const air = (snow: boolean): number => {
      const lv = { ...LEVELS[0], snow };
      const r = new Run(TUNE, VALAIS, 0, false, lv); r.launch(); emptySlope(r); steps(r, 30);
      r.press(); r.update(DT);
      let t = 0;
      for (; t < 300 && !r.m.grounded; t++) r.update(DT);
      r.release();
      return t;
    };
    expect(air(true)).toBeGreaterThan(air(false));
    const r = new Run(TUNE, VALAIS, 0, false, { ...LEVELS[0], snow: true });
    expect(r.gravity).toBe(TUNE.physics.gravity);
  });
});
