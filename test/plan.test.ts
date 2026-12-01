import { describe, expect, it } from 'vitest';
import { DAY, HOUR, MINUTE, nextReadAt, OVERLAY_PLAN, PAGE_PLAN, ReadLog, withinCaps, type ReadPlan } from '../src/index.js';

/** Runs a reader that reads whenever nextReadAt allows, for `ms`, and returns the reading times. */
function simulate(plan: ReadPlan, ms: number, eagerAt: number[] = []): number[] {
  const log: number[] = [];
  let now = 0;
  let last = 0;
  let eagerUntil = 0;
  const t0 = 1_800_000_000_000;
  while (now < ms) {
    for (const e of eagerAt) if (e <= now && e > now - 1000) eagerUntil = t0 + now + (plan.eagerForMs ?? 0);
    const at = nextReadAt(plan, log, t0 + now, last, eagerUntil) - t0;
    if (at <= now) {
      log.push(t0 + now);
      last = t0 + now;
    }
    now = Math.max(now + 1000, Math.min(at, now + MINUTE));
  }
  return log.map((t) => t - t0);
}
function maxInWindow(ts: number[], w: number): number {
  let best = 0;
  for (let i = 0, j = 0; i < ts.length; i++) {
    while ((ts[i] as number) - (ts[j] as number) >= w) j++;
    best = Math.max(best, i - j + 1);
  }
  return best;
}

describe('reading budget', () => {
  it('a donation page open all day: every 3 minutes, at most 40 an hour and 250 a day, even with taps', () => {
    const plain = simulate(PAGE_PLAN, HOUR);
    expect(plain.length).toBe(20);
    const day = simulate(PAGE_PLAN, DAY, Array.from({ length: 48 }, (_, i) => i * 30 * MINUTE));
    expect(maxInWindow(day, HOUR)).toBeLessThanOrEqual(40);
    expect(day.length).toBeLessThanOrEqual(250);
  });
  it('a stream overlay all day: once a minute, then slower, never more than 60 an hour or 700 a day', () => {
    const day = simulate(OVERLAY_PLAN, DAY);
    expect(day.slice(0, 60).every((t, i) => t === i * MINUTE)).toBe(true);
    expect(maxInWindow(day, HOUR)).toBeLessThanOrEqual(60);
    expect(day.length).toBeLessThanOrEqual(700);
    expect(day.length).toBeGreaterThan(600); // it keeps going all day
    const two = simulate(OVERLAY_PLAN, 2 * DAY);
    expect(maxInWindow(two, DAY)).toBeLessThanOrEqual(700);
  });
  it('page and overlay on one computer stay inside the free allowance of that IP (100 an hour, 1,000 a day)', () => {
    const both = [...simulate(OVERLAY_PLAN, DAY), ...simulate(PAGE_PLAN, DAY, Array.from({ length: 96 }, (_, i) => i * 15 * MINUTE))].sort((a, b) => a - b);
    expect(maxInWindow(both, HOUR)).toBeLessThanOrEqual(100);
    expect(both.length).toBeLessThanOrEqual(1000);
  });
  it('caps hold across reloads and tabs (one shared log)', () => {
    const store = { v: null as string | null, get() { return this.v; }, set(x: string) { this.v = x; } };
    let now = 1_800_000_000_000;
    const a = new ReadLog(store, () => now);
    for (let i = 0; i < 40; i++) a.add(now + i);
    const b = new ReadLog(store, () => now);
    now += 100;
    expect(withinCaps(PAGE_PLAN, b.list(), now)).toBe(false);
    expect(nextReadAt(PAGE_PLAN, b.list(), now, now)).toBe(1_800_000_000_000 + HOUR);
    now += HOUR;
    expect(withinCaps(PAGE_PLAN, b.list(), now)).toBe(true);
    store.v = 'garbage';
    expect(new ReadLog(store, () => now).list()).toEqual([]);
  });
});
