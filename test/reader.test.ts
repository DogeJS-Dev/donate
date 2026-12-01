import { describe, expect, it } from 'vitest';
import { DonationReader, PAGE_PLAN, OVERLAY_PLAN, snapshotKey, type ChainSource, type ReadState, type Donation } from '../src/index.js';
import { makePublicService, rateLimited } from '../shared/public-service.js';
// @ts-expect-error plain JavaScript test helper without types
import { createFakePublic, fakePubkey, p2pkhAddressOfPubkey } from './vendor/fake-public.mjs';

const D = 100_000_000n;
const mem = () => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

function setup(source: ChainSource, storage = mem(), plan = PAGE_PLAN, address = 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5') {
  const states: ReadState[] = [];
  const fresh: Donation[][] = [];
  let now = 1_800_000_000_000;
  const r = new DonationReader({
    address, since: 0, plan, source, limit: 50, firstLimit: 100, storage, logKey: 'log', now: () => now,
    setTimer: () => 1, clearTimer: () => undefined, // tests drive read() by hand
    pausedUntil: (e) => rateLimited(e)?.retryAt,
    onState: (s, f) => { states.push(s); fresh.push(f); },
  });
  return { r, states, fresh, storage, tick: (ms: number) => (now += ms) };
}

describe('reading donations from the free public service', () => {
  it('first reading is the baseline; a later donation is reported once as new', async () => {
    const fake = createFakePublic();
    const pub = makePublicService(null, { fetch: fake.fetch() }, { cacheMs: 0 });
    const addr = p2pkhAddressOfPubkey(fakePubkey('rescue'));
    fake.fund(addr, 25n * D);
    fake.fund(addr, 10n * D);
    const { r, states, fresh, tick } = setup(pub as unknown as ChainSource, mem(), PAGE_PLAN, addr);
    r.start();
    expect(states[0]?.status).toBe('loading');
    expect(states[0]?.snapshot).toBeNull(); // nothing known yet: no zero
    await r.read();
    const s1 = states.at(-1) as ReadState;
    expect(s1.status).toBe('ok');
    expect(s1.snapshot?.donations.map((d) => d.koinu).sort()).toEqual([10n * D, 25n * D].sort());
    expect(fresh.at(-1)).toEqual([]);
    expect(fake.state.counts.blockcypher).toBe(1); // one request per reading
    fake.fund(addr, 7n * D);
    tick(3 * 60_000);
    await r.read();
    expect(fresh.at(-1)?.map((d) => d.koinu)).toEqual([7n * D]);
    tick(3 * 60_000);
    await r.read();
    expect(fresh.at(-1)).toEqual([]);
    expect(fake.state.counts.blockcypher).toBe(3);
  });

  it('a failed reading keeps the last known figures and says so; it never shows zero', async () => {
    let fail = false;
    const src: ChainSource = { async getAddressTransactions() { if (fail) throw new Error('down'); return [{ txid: 'a'.repeat(64), outputs: [{ address: 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5', valueKoinu: 5n * D }], status: { confirmed: true, blockHeight: 1, blockTime: 1_799_000_000 } }]; } };
    const { r, states, tick } = setup(src);
    r.start();
    await r.read();
    fail = true;
    tick(10 * 60_000);
    await r.read();
    const s = states.at(-1) as ReadState;
    expect(s.status).toBe('failed');
    expect(s.snapshot?.donations[0]?.koinu).toBe(5n * D);
  });

  it('a failure with nothing known shows nothing, not zero', async () => {
    const { r, states } = setup({ async getAddressTransactions() { throw new Error('down'); } });
    r.start();
    await r.read();
    expect(states.at(-1)).toEqual({ status: 'failed', snapshot: null });
  });

  it('used-up allowance is "paused" with the time it resumes', async () => {
    const fake = createFakePublic();
    fake.state.bc429 = true;
    const pub = makePublicService(null, { fetch: fake.fetch() });
    const { r, states } = setup(pub as unknown as ChainSource, mem(), OVERLAY_PLAN, p2pkhAddressOfPubkey(fakePubkey('x')));
    r.start();
    await r.read();
    const s = states.at(-1) as ReadState;
    expect(s.status).toBe('paused');
    expect(typeof s.retryAt).toBe('number');
  });

  it('a reading saved by another tab a moment ago is used instead of asking again', async () => {
    let calls = 0;
    const src: ChainSource = { async getAddressTransactions() { calls++; return []; } };
    const storage = mem();
    const a = setup(src, storage);
    a.r.start();
    await a.r.read();
    storage.setItem(snapshotKey('DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5', 0), JSON.stringify({ at: 1_800_000_000_000 + 5000, partial: false, d: [] }));
    a.tick(10_000);
    await a.r.read();
    expect(calls).toBe(1);
    a.tick(60_000);
    await a.r.read();
    expect(calls).toBe(2);
  });

  it('a reload within a minute reuses the saved reading (no request) and shows it at once', async () => {
    let calls = 0;
    const src: ChainSource = { async getAddressTransactions() { calls++; return []; } };
    const storage = mem();
    const a = setup(src, storage);
    a.r.start();
    await a.r.read();
    expect(calls).toBe(1);
    expect(storage.m.has(snapshotKey('DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5', 0))).toBe(true);
    const delays: number[] = [];
    const states: ReadState[] = [];
    const b = new DonationReader({ address: 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5', since: 0, plan: PAGE_PLAN, source: src, limit: 50, firstLimit: 100, storage, logKey: 'log', setTimer: (_f, ms) => (delays.push(ms), 1), clearTimer: () => undefined, onState: (s) => states.push(s) });
    b.start();
    expect(states[0]?.status).toBe('ok');
    expect(states[0]?.snapshot?.at).toBeGreaterThan(0);
    expect(delays[0]).toBeGreaterThan(60_000); // next reading only after the normal gap
    expect(calls).toBe(1);
  });

  it('offline: no request at all, the status says offline', async () => {
    let calls = 0;
    const states: ReadState[] = [];
    const r = new DonationReader({ address: 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5', since: 0, plan: PAGE_PLAN, source: { async getAddressTransactions() { calls++; return []; } }, limit: 50, firstLimit: 100, storage: null, logKey: 'l', canRead: () => 'offline', setTimer: () => 1, clearTimer: () => undefined, onState: (s) => states.push(s) });
    r.start();
    await r.read();
    expect(calls).toBe(0);
    expect(states.at(-1)?.status).toBe('offline');
  });
});
