/**
 * How often a donation page and a stream overlay read the chain, so they stay inside the free public service's
 * allowance. BlockCypher allows 3 requests a second, 100 an hour and 1,000 a day per IP address (the browser
 * calls it directly, so every visitor has their own allowance). One reading is one request: the newest 50
 * transactions of the address (the first reading in a browser may take two, for 100).
 *
 * Donation page (/d/), while the tab is visible:
 *   every 3 minutes = 20 an hour. After the visitor taps "Open in wallet" or copies the address, every 30 s for
 *   10 minutes (at most 20 more) so the thank-you appears quickly. Never more than 40 in any hour or 250 in any
 *   day from this browser for all donation pages together. A hidden tab reads nothing.
 * Stream overlay (/d/overlay/), all the time it is loaded:
 *   every 60 s = 60 an hour, for up to 450 readings in a day; after that every 3 minutes (20 an hour), never more
 *   than 700 in a day. A whole day therefore uses at most 700.
 * Both on one streaming computer (same IP, e.g. OBS plus the page in a browser): 60 + 40 = 100 an hour at the very
 * most and 700 + 250 = 950 a day, inside 100 and 1,000. Pages of other DogeJS apps in the same browser share the
 * site-wide budget kept by @dogejs/backends, which refuses rather than exceed it.
 */

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface ReadPlan {
  /** Normal gap between readings. */
  gapMs: number;
  /** Gap while waiting for a donation the visitor just started (page only). */
  eagerGapMs?: number;
  /** How long the eager mode lasts. */
  eagerForMs?: number;
  /** After this many readings in the last 24 h, the gap becomes slowGapMs. */
  slowAfter?: number;
  slowGapMs?: number;
  hourCap: number;
  dayCap: number;
}

export const PAGE_PLAN: ReadPlan = { gapMs: 3 * MINUTE, eagerGapMs: 30_000, eagerForMs: 10 * MINUTE, hourCap: 40, dayCap: 250 };
export const OVERLAY_PLAN: ReadPlan = { gapMs: MINUTE, slowAfter: 450, slowGapMs: 3 * MINUTE, hourCap: 60, dayCap: 700 };
/** With the owner's own server there is no allowance to respect: every 60 s (page) or 20 s (overlay). */
export const OWN_PAGE_PLAN: ReadPlan = { gapMs: MINUTE, eagerGapMs: 15_000, eagerForMs: 10 * MINUTE, hourCap: 1000, dayCap: 20_000 };
export const OWN_OVERLAY_PLAN: ReadPlan = { gapMs: 20_000, hourCap: 1000, dayCap: 20_000 };

/** A reading younger than this is reused instead of asking again (a reload, a second tab). */
export const FRESH_MS = 60_000;

/** Readings made (ms timestamps), oldest first, kept for one day. */
export function prune(log: readonly number[], now: number): number[] {
  return log.filter((t) => t > now - DAY && t <= now + MINUTE).sort((a, b) => a - b);
}

export function countSince(log: readonly number[], from: number): number {
  let n = 0;
  for (const t of log) if (t > from) n++;
  return n;
}

/**
 * When the next reading may happen (ms timestamp). `last` is when the latest reading of this page happened
 * (0 = never), `eagerUntil` is the end of the eager window (0 = none). The caps are counted over `log`.
 */
export function nextReadAt(plan: ReadPlan, log: readonly number[], now: number, last: number, eagerUntil = 0): number {
  const l = prune(log, now);
  let gap = plan.gapMs;
  if (plan.eagerGapMs !== undefined && eagerUntil > now) gap = Math.min(gap, plan.eagerGapMs);
  if (plan.slowAfter !== undefined && plan.slowGapMs !== undefined && l.length >= plan.slowAfter) gap = Math.max(gap, plan.slowGapMs);
  let at = last > 0 ? last + gap : now;
  // Hour cap: wait until the oldest reading of the last hour is an hour old.
  const inHour = l.filter((t) => t > now - HOUR);
  if (inHour.length >= plan.hourCap) at = Math.max(at, (inHour[inHour.length - plan.hourCap] as number) + HOUR);
  if (l.length >= plan.dayCap) at = Math.max(at, (l[l.length - plan.dayCap] as number) + DAY);
  return Math.max(at, now);
}

/** True when a reading may happen right now under the caps (gap ignored): used before a manual "Check now". */
export function withinCaps(plan: ReadPlan, log: readonly number[], now: number): boolean {
  const l = prune(log, now);
  return countSince(l, now - HOUR) < plan.hourCap && l.length < plan.dayCap;
}

/** The most readings a plan can make in one hour and in one day (for the docs and the tests). */
export function worstCase(plan: ReadPlan): { hour: number; day: number } {
  return { hour: plan.hourCap, day: plan.dayCap };
}

export interface LogStore {
  get(): string | null;
  set(v: string): void;
}

/** The log of readings, kept in localStorage so tabs and reloads share it (memory only when storage is blocked). */
export class ReadLog {
  private mem: number[] = [];
  constructor(private readonly store: LogStore | null, private readonly now: () => number = Date.now) {
    this.mem = this.load();
  }
  private load(): number[] {
    try {
      const v = JSON.parse(this.store?.get() ?? '[]') as unknown;
      if (Array.isArray(v)) return prune(v.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)), this.now());
    } catch {
      /* damaged: start again */
    }
    return prune(this.mem, this.now());
  }
  list(): number[] {
    this.mem = this.store ? this.load() : prune(this.mem, this.now());
    return this.mem;
  }
  add(t = this.now()): void {
    const l = [...this.list(), t];
    this.mem = prune(l, this.now());
    try {
      this.store?.set(JSON.stringify(this.mem));
    } catch {
      /* kept in memory */
    }
  }
}
