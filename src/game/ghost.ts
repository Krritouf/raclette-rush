// The ghost of an Adventure level: the player's best try at it, replayed as a see-through wheel
// rolling alongside. A run is sampled every GHOST_DT seconds of game time (where the wheel is and
// how it is turned); the best try of each level is kept in its own storage key, apart from the
// save, as it is the biggest thing the game keeps.

import type { Store } from './save';

/** Seconds of game time between two samples. */
export const GHOST_DT = 0.1;
/** The storage key of the ghosts. */
export const GHOST_KEY = 'raclette_rush_ghosts';
/** The most samples a ghost keeps (ten minutes): a longer try is cut. */
const MAX_SAMPLES = 6000;

/** One try at a level. */
export interface Ghost {
  /** It reached the finish, and how long it took (game time); else how far it got. */
  won: boolean;
  time: number;
  x: number;
  /** The wheel rolled, and its size. */
  cheese: string;
  r: number;
  /** x, y, angle, for each sample in turn. */
  frames: number[];
}

/** Takes the samples of a run as it goes. */
export class GhostRecorder {
  private frames: number[] = [];
  private next = 0;

  /** The wheel at game time t; keeps a sample each GHOST_DT. */
  sample(t: number, x: number, y: number, a: number): void {
    while (t >= this.next && this.frames.length < MAX_SAMPLES * 3) {
      this.frames.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(a * 100) / 100);
      this.next += GHOST_DT;
    }
  }

  /** The try, once it is over. */
  result(won: boolean, time: number, x: number, cheese: string, r: number): Ghost {
    return { won, time, x, cheese, r, frames: this.frames };
  }
}

/** True when try a beats try b: a finish beats none, a faster finish a slower one, otherwise the furthest. */
export function better(a: Ghost, b: Ghost | null | undefined): boolean {
  if (!b) return a.frames.length > 0;
  if (a.won !== b.won) return a.won;
  return a.won ? a.time < b.time : a.x > b.x;
}

/** Where the ghost is at game time t, or null once its try is over. */
export function ghostAt(g: Ghost, t: number): { x: number; y: number; a: number } | null {
  const n = g.frames.length / 3, f = t / GHOST_DT, i = Math.floor(f);
  if (t < 0 || i + 1 >= n) return null;
  const k = f - i, F = g.frames, p = i * 3, q = p + 3;
  return { x: F[p] + (F[q] - F[p]) * k, y: F[p + 1] + (F[q + 1] - F[p + 1]) * k, a: F[p + 2] + (F[q + 2] - F[p + 2]) * k };
}

const isGhost = (g: unknown): g is Ghost => {
  const o = g as Ghost;
  return !!o && typeof o.won === 'boolean' && [o.time, o.x, o.r].every(v => typeof v === 'number' && Number.isFinite(v))
    && typeof o.cheese === 'string' && Array.isArray(o.frames) && o.frames.length % 3 === 0 && o.frames.length <= MAX_SAMPLES * 3
    && o.frames.every(v => typeof v === 'number' && Number.isFinite(v));
};

/** The best try of each level, by the level's index; a broken one is left out. */
export function loadGhosts(store: Store): Record<number, Ghost> {
  const out: Record<number, Ghost> = {};
  try {
    const raw = JSON.parse(store.getItem(GHOST_KEY) || '{}') as Record<string, unknown>;
    for (const [k, g] of Object.entries(raw ?? {})) if (/^\d+$/.test(k) && isGhost(g)) out[Number(k)] = g;
  } catch { /* a broken store: no ghosts */ }
  return out;
}

/** Writes the ghosts; a full or blocked storage is ignored. */
export function storeGhosts(store: Store, ghosts: Record<number, Ghost>): void {
  try { store.setItem(GHOST_KEY, JSON.stringify(ghosts)); } catch { /* storage full or blocked */ }
}
