/**
 * From an address's transactions to the numbers on a donation page: which payments are donations, the total
 * raised (exact koinu, bigint), how many, the most recent, and how a fresh reading merges with what this
 * browser already knew. Pure functions: no network, no DOM.
 */

/** What is needed from a transaction (a subset of @dogejs/backends' Transaction). */
export interface ChainTx {
  txid: string;
  outputs: ReadonlyArray<{ address?: string; valueKoinu: bigint }>;
  inputs?: ReadonlyArray<{ prevout?: { address?: string } }>;
  status: { confirmed: boolean; blockHeight?: number; blockTime?: number };
}

export interface Donation {
  txid: string;
  koinu: bigint;
  /** Unix seconds of the block; undefined while not yet in a block. */
  time: number | undefined;
  confirmed: boolean;
}

/**
 * Donations to `address` among `txs`: every transaction that pays the address, except
 * - transactions that spend from the address itself (the owner moving coins; their "change" is not a donation), and
 * - confirmed transactions in blocks before `since` (unix seconds; 0 counts everything).
 * Payments not yet in a block always count (they are the newest). Several outputs to the address in one
 * transaction are one donation.
 */
export function donationsTo(address: string, txs: readonly ChainTx[], since: number): Donation[] {
  const out: Donation[] = [];
  const seen = new Set<string>();
  for (const tx of txs) {
    if (seen.has(tx.txid)) continue;
    seen.add(tx.txid);
    if (tx.status.confirmed && since > 0 && (tx.status.blockTime === undefined || tx.status.blockTime < since)) continue;
    if (tx.inputs?.some((i) => i.prevout?.address === address)) continue;
    let k = 0n;
    for (const o of tx.outputs) if (o.address === address) k += o.valueKoinu;
    if (k > 0n) out.push({ txid: tx.txid, koinu: k, time: tx.status.confirmed ? tx.status.blockTime : undefined, confirmed: tx.status.confirmed });
  }
  return sortNewest(out);
}

/** Newest first: not-yet-confirmed first, then by block time, then by txid so the order is stable. */
export function sortNewest(list: Donation[]): Donation[] {
  return list.sort((a, b) => {
    if (a.confirmed !== b.confirmed) return a.confirmed ? 1 : -1;
    const d = (b.time ?? 0) - (a.time ?? 0);
    return d !== 0 ? d : a.txid < b.txid ? -1 : a.txid > b.txid ? 1 : 0;
  });
}

export function total(list: readonly Donation[]): bigint {
  let t = 0n;
  for (const d of list) t += d.koinu;
  return t;
}

/**
 * Merges a fresh reading into what was known. The fresh list wins for every transaction it has. Known
 * confirmed donations that the fresh reading no longer reaches (older than its window) are kept, so a
 * campaign with more donations than one reading returns still adds up. A known donation that was not yet in
 * a block and is missing from a fresh reading is dropped: such a payment would be listed first, so it was
 * replaced or never made it.
 */
export function mergeDonations(known: readonly Donation[], fresh: readonly Donation[]): Donation[] {
  const byId = new Map<string, Donation>();
  for (const d of known) if (d.confirmed) byId.set(d.txid, d);
  for (const d of fresh) byId.set(d.txid, d);
  return sortNewest([...byId.values()]);
}

/** Donations that are new compared to a set of txids already seen (for the thank-you state and stream alerts). */
export function newSince(seen: ReadonlySet<string>, list: readonly Donation[]): Donation[] {
  return list.filter((d) => !seen.has(d.txid));
}

/* ---------- what this browser remembers between visits ---------- */

export interface Snapshot {
  /** When the reading was made (ms). */
  at: number;
  donations: Donation[];
  /** True when the first reading hit its limit before reaching the campaign start: the total may be higher. */
  partial: boolean;
}

export const SNAPSHOT_KEEP = 400;

export function snapshotToJson(s: Snapshot): string {
  return JSON.stringify({ at: s.at, partial: s.partial, d: s.donations.slice(0, SNAPSHOT_KEEP).map((d) => [d.txid, d.koinu.toString(), d.time ?? null, d.confirmed ? 1 : 0]) });
}

/** Reads a saved snapshot back; anything malformed gives null (never a made-up zero). */
export function snapshotFromJson(text: string | null): Snapshot | null {
  if (!text) return null;
  try {
    const v = JSON.parse(text) as { at?: unknown; partial?: unknown; d?: unknown };
    if (typeof v.at !== 'number' || !Number.isFinite(v.at) || !Array.isArray(v.d) || v.d.length > SNAPSHOT_KEEP) return null;
    const donations: Donation[] = [];
    for (const r of v.d) {
      if (!Array.isArray(r) || r.length !== 4) return null;
      const [txid, k, time, c] = r as unknown[];
      if (typeof txid !== 'string' || !/^[0-9a-f]{64}$/.test(txid) || typeof k !== 'string' || !/^\d{1,19}$/.test(k)) return null;
      if (time !== null && (typeof time !== 'number' || !Number.isInteger(time))) return null;
      donations.push({ txid, koinu: BigInt(k), time: time === null ? undefined : (time as number), confirmed: c === 1 });
    }
    return { at: v.at, partial: v.partial === true, donations: sortNewest(donations) };
  } catch {
    return null;
  }
}

/** The figures a page shows. */
export interface Summary {
  raised: bigint;
  count: number;
  recent: Donation[];
  partial: boolean;
}
export function summarize(s: Snapshot, recent = 5): Summary {
  return { raised: total(s.donations), count: s.donations.length, recent: s.donations.slice(0, recent), partial: s.partial };
}
