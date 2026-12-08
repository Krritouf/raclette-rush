import { describe, expect, it } from 'vitest';
import levelsData from '../../data/levels.json';
import { GHOST_DT, GHOST_KEY, GhostRecorder, better, ghostAt, loadGhosts, storeGhosts, type Ghost } from '../../src/game/ghost';
import type { Store } from '../../src/game/save';
import { Run } from '../../src/game/run';
import type { LevelDef } from '../../src/game/types';
import { DT, TUNE, VALAIS } from './fixtures';

const memory = (): Store & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};
const ghost = (o: Partial<Ghost>): Ghost => ({ won: false, time: 10, x: 1000, cheese: 'valais', r: 22, frames: [0, 0, 0, 1, 1, 1], ...o });

describe('the ghost of a level', () => {
  it('replays a run where the wheel was, sample by sample', () => {
    const r = new Run(TUNE, VALAIS, 0, false, (levelsData as LevelDef[])[0]); r.launch();
    const rec = new GhostRecorder(), seen: [number, number][] = [];
    for (let i = 0; i < 120; i++) { rec.sample(r.time, r.m.x, r.m.y, r.m.a); r.update(DT); if (i % 30 === 0) seen.push([r.time, r.m.x]); }
    const g = rec.result(false, r.time, r.m.x, 'valais', r.m.r);
    expect(g.frames.length / 3).toBeGreaterThanOrEqual(Math.floor(r.time / GHOST_DT));
    for (const [t, x] of seen.slice(0, -1)) expect(Math.abs(ghostAt(g, t)!.x - x)).toBeLessThan(15);
    expect(ghostAt(g, r.time + 5)).toBeNull();
  });

  it('keeps the best try: a finish beats none, a faster finish a slower one, else the furthest', () => {
    expect(better(ghost({}), null)).toBe(true);
    expect(better(ghost({ won: true, time: 50 }), ghost({ won: false, x: 99999 }))).toBe(true);
    expect(better(ghost({ won: true, time: 40 }), ghost({ won: true, time: 50 }))).toBe(true);
    expect(better(ghost({ won: true, time: 60 }), ghost({ won: true, time: 50 }))).toBe(false);
    expect(better(ghost({ x: 1200 }), ghost({ x: 1000 }))).toBe(true);
    expect(better(ghost({ won: false }), ghost({ won: true }))).toBe(false);
  });

  it('is kept apart from the save, and a broken one is left out', () => {
    const s = memory();
    storeGhosts(s, { 2: ghost({ won: true }) });
    expect(loadGhosts(s)[2].won).toBe(true);
    s.m.set(GHOST_KEY, JSON.stringify({ 1: { won: 'yes' }, 3: ghost({}), x: ghost({}) }));
    expect(Object.keys(loadGhosts(s))).toEqual(['3']);
    s.m.set(GHOST_KEY, '{broken');
    expect(loadGhosts(s)).toEqual({});
  });
});
