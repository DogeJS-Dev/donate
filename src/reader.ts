/**
 * Reads an address's donations on a schedule (plan.ts), remembers the last reading in this browser, and tells
 * the page what to show. Never shows a made-up zero: until a reading succeeds the page has nothing, and when a
 * later reading fails it keeps the last known figures and says it could not update.
 */
import { donationsTo, mergeDonations, newSince, snapshotFromJson, snapshotToJson, type ChainTx, type Donation, type Snapshot } from './donations.js';
import { FRESH_MS, nextReadAt, ReadLog, type LogStore, type ReadPlan } from './plan.js';

export interface ChainSource {
  getAddressTransactions(address: string, opts?: { limit?: number }): Promise<ChainTx[]>;
}

export type ReadStatus =
  /** Nothing known yet, a reading is under way. */
  | 'loading'
  /** The figures are from a reading that just worked. */
  | 'ok'
  /** The latest reading failed; figures (if any) are the last known. */
  | 'failed'
  /** The free service's allowance is used up for now; resumes at retryAt. */
  | 'paused'
  /** The device is offline. */
  | 'offline'
  /** Live totals are off (the visitor turned the free service off, or there is no way to read). */
  | 'off';

export interface ReadState {
  status: ReadStatus;
  snapshot: Snapshot | null;
  retryAt?: number;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export interface ReaderOptions {
  address: string;
  since: number;
  plan: ReadPlan;
  source: ChainSource;
  /** Transactions per reading; the first reading in a browser may ask for `firstLimit`. */
  limit: number;
  firstLimit: number;
  storage: StorageLike | null;
  /** Shared log key: all readers of one kind (pages, overlays) count together. */
  logKey: string;
  onState(s: ReadState, fresh: Donation[]): void;
  now?: () => number;
  /** Is it fine to read now (visible tab, online)? Return false to wait for wake(). */
  canRead?: () => 'yes' | 'hidden' | 'offline';
  /** Is this error "paused by the allowance"? Returns the retry time (ms) or undefined. */
  pausedUntil?: (e: unknown) => number | undefined;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (h: unknown) => void;
}

export const snapshotKey = (address: string, since: number): string => `dogejs.donate.snap.${address}.${since}`;

/**
 * Combines a fresh reading with what was known. `txs` are the newest `limit` transactions; when the list is
 * full, the reading may not reach back to the campaign start. Then the result is complete only if what was
 * known was complete and the fresh window overlaps it in time.
 */
export function combine(known: Snapshot | null, txs: readonly ChainTx[], limit: number, address: string, since: number, now: number): Snapshot {
  const fresh = donationsTo(address, txs, since);
  const full = txs.length >= limit;
  let oldest = Infinity;
  for (const t of txs) if (t.status.confirmed && t.status.blockTime !== undefined) oldest = Math.min(oldest, t.status.blockTime);
  const reachesStart = !full || (since > 0 && oldest < since);
  const overlaps = !!known && !known.partial && oldest !== Infinity && oldest * 1000 <= known.at;
  const donations = known ? mergeDonations(known.donations, fresh) : fresh;
  return { at: now, donations, partial: !(reachesStart || overlaps) };
}

export class DonationReader {
  private snap: Snapshot | null = null;
  private status: ReadStatus = 'loading';
  private retryAt: number | undefined;
  private seen: Set<string> | null = null;
  private timer: unknown;
  private busy = false;
  private stopped = true;
  private last = 0;
  private eagerUntil = 0;
  private failures = 0;
  private readonly log: ReadLog;
  private readonly now: () => number;
  private readonly key: string;

  constructor(private readonly o: ReaderOptions) {
    this.now = o.now ?? Date.now;
    this.key = snapshotKey(o.address, o.since);
    const st = o.storage;
    const store: LogStore | null = st
      ? {
          get: () => {
            try {
              return st.getItem(o.logKey);
            } catch {
              return null;
            }
          },
          set: (v) => {
            try {
              st.setItem(o.logKey, v);
            } catch {
              /* full */
            }
          },
        }
      : null;
    this.log = new ReadLog(store, this.now);
  }

  private load(): Snapshot | null {
    try {
      return snapshotFromJson(this.o.storage?.getItem(this.key) ?? null);
    } catch {
      return null;
    }
  }
  private save(s: Snapshot): void {
    try {
      this.o.storage?.setItem(this.key, snapshotToJson(s));
    } catch {
      /* memory only */
    }
  }
  private emit(fresh: Donation[] = []): void {
    this.o.onState({ status: this.status, snapshot: this.snap, ...(this.retryAt !== undefined ? { retryAt: this.retryAt } : {}) }, fresh);
  }
  get state(): ReadState {
    return { status: this.status, snapshot: this.snap, ...(this.retryAt !== undefined ? { retryAt: this.retryAt } : {}) };
  }
  /** Readings this browser made in the last hour and day (for the docs line in Advanced). */
  usage(): { hour: number; day: number } {
    const l = this.log.list();
    const n = this.now();
    return { hour: l.filter((t) => t > n - 3_600_000).length, day: l.length };
  }

  start(): void {
    this.stopped = false;
    this.snap = this.load();
    if (this.snap && this.now() - this.snap.at < FRESH_MS) {
      // A reading from a moment ago (reload, another tab): use it and count from it.
      this.status = 'ok';
      this.seen = new Set(this.snap.donations.map((d) => d.txid));
      this.last = this.snap.at;
    } else this.status = this.snap ? 'failed' : 'loading';
    if (this.snap && this.status === 'failed') this.status = 'loading';
    this.emit();
    this.schedule();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer !== undefined) (this.o.clearTimer ?? clearTimeout)(this.timer as ReturnType<typeof setTimeout>);
    this.timer = undefined;
  }

  /** Read sooner for a while (the visitor just opened their wallet). */
  eager(): void {
    if (this.o.plan.eagerForMs === undefined) return;
    this.eagerUntil = this.now() + this.o.plan.eagerForMs;
    this.schedule();
  }

  /** The tab became visible again or the device came back online. */
  wake(): void {
    if (!this.stopped) this.schedule();
  }

  private schedule(): void {
    if (this.stopped) return;
    if (this.timer !== undefined) (this.o.clearTimer ?? clearTimeout)(this.timer as ReturnType<typeof setTimeout>);
    this.timer = undefined;
    const can = this.o.canRead?.() ?? 'yes';
    if (can === 'offline') {
      this.status = 'offline';
      this.emit();
      return;
    }
    if (can === 'hidden') return;
    const now = this.now();
    let at = nextReadAt(this.o.plan, this.log.list(), now, this.last, this.eagerUntil);
    if (this.failures > 0) at = Math.max(at, this.last + Math.min(15 * 60_000, this.o.plan.gapMs * 2 ** (this.failures - 1)));
    if (this.retryAt !== undefined && this.retryAt > now) at = Math.max(at, this.retryAt);
    const ms = Math.max(0, at - now);
    this.timer = (this.o.setTimer ?? setTimeout)(() => {
      this.timer = undefined;
      void this.read().then(() => this.schedule());
    }, Math.min(ms, 2_147_000_000));
  }

  /** One reading now (if the caps allow). Resolves when done. */
  async read(): Promise<void> {
    if (this.busy || this.stopped) return;
    const can = this.o.canRead?.() ?? 'yes';
    if (can !== 'yes') {
      if (can === 'offline') {
        this.status = 'offline';
        this.emit();
      }
      return;
    }
    // Another tab may have read a moment ago: use that instead of asking again.
    const stored = this.load();
    const now = this.now();
    if (stored && now - stored.at < FRESH_MS && (!this.snap || stored.at > this.snap.at)) {
      this.accept(stored);
      this.last = Math.max(this.last, stored.at);
      return;
    }
    this.busy = true;
    const known = this.snap ?? stored;
    const limit = known ? this.o.limit : this.o.firstLimit;
    this.log.add(now);
    this.last = now;
    try {
      const txs = await this.o.source.getAddressTransactions(this.o.address, { limit });
      const s = combine(known, txs, limit, this.o.address, this.o.since, this.now());
      this.save(s);
      this.failures = 0;
      this.retryAt = undefined;
      this.accept(s);
    } catch (e) {
      const until = this.o.pausedUntil?.(e);
      if (until !== undefined) {
        this.status = 'paused';
        this.retryAt = until;
      } else {
        this.status = 'failed';
        this.failures++;
      }
      if (!this.snap && known) this.snap = known;
      this.emit();
    } finally {
      this.busy = false;
    }
  }

  private accept(s: Snapshot): void {
    this.snap = s;
    this.status = 'ok';
    let fresh: Donation[] = [];
    if (this.seen === null) this.seen = new Set(s.donations.map((d) => d.txid));
    else {
      fresh = newSince(this.seen, s.donations);
      for (const d of fresh) this.seen.add(d.txid);
    }
    this.emit(fresh);
  }
}
