import { describe, expect, it } from 'vitest';
import { bestToday, dailySeed, dayOf, recordDaily } from '../../src/game/daily';
import { SAVE_KEY, defaults, load, type Store } from '../../src/game/save';

describe('the daily challenge', () => {
  it('names a day by its local date', () => {
    expect(dayOf(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08');
    expect(dayOf(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01');
  });

  it('gives everyone the same mountain on a day, and another one the next day', () => {
    expect(dailySeed('2026-12-08')).toBe(dailySeed('2026-12-08'));
    expect(dailySeed('2026-12-09')).not.toBe(dailySeed('2026-12-08'));
    const s = dailySeed('2026-12-08');
    expect(Number.isInteger(s) && s > 0 && s < 2 ** 31).toBe(true);
  });

  it("keeps the day's best, and starts again the next day", () => {
    let d = { day: '', best: 0 };
    let r = recordDaily(d, '2026-12-08', 500); d = r.daily;
    expect(r.record).toBe(true);
    r = recordDaily(d, '2026-12-08', 300); d = r.daily;
    expect(r.record).toBe(false);
    expect(d.best).toBe(500);
    expect(bestToday(d, '2026-12-09')).toBe(0);
    r = recordDaily(d, '2026-12-09', 120);
    expect(r).toEqual({ daily: { day: '2026-12-09', best: 120 }, record: true });
  });

  it('is kept in the save, and a broken value falls back to none', () => {
    const m = new Map<string, string>();
    const store: Store = { getItem: k => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
    m.set(SAVE_KEY, JSON.stringify({ daily: { day: '2026-12-08', best: 812 } }));
    expect(load(store).daily).toEqual({ day: '2026-12-08', best: 812 });
    m.set(SAVE_KEY, JSON.stringify({ daily: { day: 'yesterday', best: -3 } }));
    expect(load(store).daily).toEqual(defaults().daily);
  });
});
