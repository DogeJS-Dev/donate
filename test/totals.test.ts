import { describe, expect, it } from 'vitest';
import { combine, donationsTo, formatDoge, goalView, koinuToFiatMinor, mergeDonations, percentOf, permilleOf, snapshotFromJson, snapshotToJson, summarize, total, type ChainTx } from '../src/index.js';

const A = 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5';
const O = 'DH5yaieqoZN36fDVciNyRueRGvGLR3mr7L';
const D = 100_000_000n;
const id = (n: number) => n.toString(16).padStart(64, '0');
const tx = (n: number, outs: [string, bigint][], time?: number, fromSelf = false): ChainTx => ({
  txid: id(n),
  outputs: outs.map(([address, valueKoinu]) => ({ address, valueKoinu })),
  inputs: [{ prevout: { address: fromSelf ? A : O } }],
  status: time === undefined ? { confirmed: false } : { confirmed: true, blockHeight: 5_000_000 + n, blockTime: time },
});

describe('totals in exact koinu', () => {
  it('adds amounts that no float could hold exactly', () => {
    const big = 9_007_199_254_740_993n; // 2^53 + 1 koinu
    const txs = [tx(1, [[A, big]], 1_800_000_000), tx(2, [[A, 1n]], 1_800_000_100), tx(3, [[A, 99_999_999n], [A, 1n]], 1_800_000_200)];
    const d = donationsTo(A, txs, 0);
    expect(total(d)).toBe(big + 1n + 100_000_000n);
    expect(d.map((x) => x.koinu)).toEqual([100_000_000n, 1n, big]); // newest first; two outputs = one donation
    expect(formatDoge(total(d))).toBe('90,071,993.54740994');
  });
  it('leaves out the owner moving coins (their change is not a donation) and other addresses', () => {
    const d = donationsTo(A, [tx(1, [[O, 50n * D], [A, 7n * D]], 1_800_000_000, true), tx(2, [[O, 9n * D]], 1_800_000_000), tx(3, [[A, 3n * D]], 1_800_000_000)], 0);
    expect(d.map((x) => x.koinu)).toEqual([3n * D]);
  });
  it('counts only donations from the campaign start; payments not yet in a block always count', () => {
    const since = 1_800_000_000;
    const txs = [tx(1, [[A, 1n * D]], since - 1), tx(2, [[A, 2n * D]], since), tx(3, [[A, 4n * D]]), tx(4, [[A, 8n * D]], since + 10)];
    expect(total(donationsTo(A, txs, since))).toBe(14n * D);
    expect(total(donationsTo(A, txs, 0))).toBe(15n * D);
    expect(donationsTo(A, txs, since)[0]).toMatchObject({ txid: id(3), confirmed: false, time: undefined });
  });
  it('percent and bar width are integer maths, floored, capped at 100', () => {
    expect(percentOf(1n, 3n)).toBe(33);
    expect(percentOf(2n, 3n)).toBe(66);
    expect(percentOf(5n, 3n)).toBe(100);
    expect(percentOf(0n, 3n)).toBe(0);
    expect(permilleOf(1049n, 5000n)).toBe(209);
    expect(koinuToFiatMinor(1050n * D, 8_000_000n)).toBe(8400n); // 1,050 DOGE at $0.08 = $84.00
    expect(koinuToFiatMinor(1n, 8_000_000n)).toBe(0n); // rounded down, never up
  });
  it('a fiat goal without a price shows DOGE and the goal, never a made-up figure', () => {
    const s = { raised: 1050n * D, count: 2, recent: [], partial: false };
    const g = { kind: 'fiat' as const, currency: 'USD' as const, minor: 100_000n };
    expect(goalView(g, s, null)).toMatchObject({ big: '1,050 DOGE raised', sub: 'Goal: $1,000', permille: null });
    expect(goalView(g, s, 8_000_000n)).toMatchObject({ big: '$84.00 raised', sub: 'of $1,000 goal', percent: 8, note: "about 1,050 DOGE at today's price" });
    expect(goalView({ kind: 'doge', koinu: 5000n * D }, { ...s, partial: true }, null).big).toBe('At least 1,050 DOGE raised');
  });
});

describe('readings over time', () => {
  it('merging keeps older confirmed donations and drops a vanished unconfirmed one', () => {
    const known = donationsTo(A, [tx(1, [[A, 1n * D]], 1_800_000_000), tx(2, [[A, 2n * D]])], 0);
    const fresh = donationsTo(A, [tx(3, [[A, 4n * D]], 1_800_000_500)], 0);
    expect(mergeDonations(known, fresh).map((d) => d.txid)).toEqual([id(3), id(1)]);
  });
  it('a full reading that does not reach the start is partial unless it overlaps a complete one', () => {
    const many = Array.from({ length: 50 }, (_, i) => tx(100 + i, [[A, D]], 1_800_001_000 + i));
    const first = combine(null, many, 50, A, 1_700_000_000, 1_800_002_000_000);
    expect(first.partial).toBe(true);
    const complete = combine(null, many.slice(0, 10), 50, A, 0, 1_800_002_000_000);
    expect(complete.partial).toBe(false);
    const later = combine(complete, many, 50, A, 0, 1_800_003_000_000);
    expect(later.partial).toBe(false);
    expect(summarize(later).count).toBe(50);
    const reaches = combine(null, [...many.slice(0, 49), tx(999, [[A, D]], 1_600_000_000)], 50, A, 1_700_000_000, 1);
    expect(reaches.partial).toBe(false);
  });
  it('a saved snapshot reads back exactly, and anything damaged reads as nothing (not zero)', () => {
    const s = combine(null, [tx(1, [[A, 9_007_199_254_740_993n]], 1_800_000_000), tx(2, [[A, D]])], 50, A, 0, 123);
    expect(snapshotFromJson(snapshotToJson(s))).toEqual(s);
    for (const bad of [null, '', '{', '{"at":1,"d":[["zz","1",null,1]]}', '{"at":1,"d":[["' + id(1) + '","-5",null,1]]}', '{"at":"x","d":[]}']) expect(snapshotFromJson(bad)).toBeNull();
  });
});
