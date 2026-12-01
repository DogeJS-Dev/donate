/**
 * Money in integers. DOGE is bigint koinu (1 DOGE = 100,000,000 koinu), fiat is bigint cents, and a rate is the
 * fiat price of one DOGE times 1e8 (priceE8, as in shared/rate.ts). No floating point ever touches an amount.
 */
import { FIAT_CURRENCIES, isFiat, type FiatCurrency } from '../shared/rate.js';

export { isFiat, FIAT_CURRENCIES };
export type Fiat = FiatCurrency;

export const KOINU_PER_DOGE = 100_000_000n;
/** Below 0.01 DOGE is dust: the smallest suggested amount. */
export const MIN_KOINU = 1_000_000n;
/** 1,000,000,000 DOGE: the largest amount or goal. */
export const MAX_KOINU = 1_000_000_000n * KOINU_PER_DOGE;
/** 100,000,000.00 in a fiat currency. */
export const MAX_FIAT_MINOR = 10_000_000_000n;
export const FIAT_SYMBOL: Record<Fiat, string> = { USD: '$', CAD: 'CA$', EUR: '€', GBP: '£', AUD: 'A$' };

/** "12", "12.5", "0.05" scaled by 10^decimals; null when not exact. No sign, no exponent, a comma counts as the point. */
export function parseScaled(input: unknown, decimals: number): bigint | null {
  if (typeof input !== 'string') return null;
  const m = /^(\d{1,15})(?:\.(\d*))?$/.exec(input.trim().replace(',', '.'));
  if (!m) return null;
  const frac = m[2] ?? '';
  if (frac.length > decimals) return null;
  return BigInt((m[1] as string) + frac.padEnd(decimals, '0'));
}

/** Exact decimal text, trailing zeros trimmed down to `min` decimals. */
export function formatScaled(value: bigint, decimals: number, min = decimals): string {
  const base = 10n ** BigInt(decimals);
  const neg = value < 0n;
  const v = neg ? -value : value;
  const whole = (v / base).toString();
  let frac = (v % base).toString().padStart(decimals, '0');
  while (frac.length > min && frac.endsWith('0')) frac = frac.slice(0, -1);
  return (neg ? '-' : '') + whole + (frac ? '.' + frac : '');
}

export function group(whole: string): string {
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "1,234.5" from koinu (thousands separators, trailing zeros trimmed). */
export function formatDoge(koinu: bigint): string {
  const [w, f] = formatScaled(koinu, 8, 0).split('.') as [string, string | undefined];
  return group(w) + (f ? '.' + f : '');
}

/** Like formatDoge but rounded to whole DOGE when the amount is large (for the big "raised" figure). */
export function formatDogeShort(koinu: bigint): string {
  if (koinu >= 1000n * KOINU_PER_DOGE) return group(((koinu + KOINU_PER_DOGE / 2n) / KOINU_PER_DOGE).toString());
  if (koinu >= 10n * KOINU_PER_DOGE) {
    const cents = (koinu + 500_000n) / 1_000_000n; // to 0.01 DOGE, half up
    return formatDoge(cents * 1_000_000n);
  }
  return formatDoge(koinu);
}

/** Plain decimal text of a koinu amount, for links and URIs (no separators). */
export function dogePlain(koinu: bigint): string {
  return formatScaled(koinu, 8, 0);
}

/** "$1,250.00", or "$1,250" with `whole`. */
export function formatFiat(minor: bigint, cur: Fiat, whole = false): string {
  const [w, f] = formatScaled(minor, 2).split('.') as [string, string];
  if (whole && f === '00') return FIAT_SYMBOL[cur] + group(w);
  return FIAT_SYMBOL[cur] + group(w) + '.' + f;
}

export type AmountCheck = { ok: true; koinu: bigint } | { ok: false; reason: 'format' | 'small' | 'large' };
/** A DOGE amount typed by a person: at most 8 decimals, from 0.01 DOGE to 1,000,000,000 DOGE. */
export function parseDoge(text: string): AmountCheck {
  const v = parseScaled(text, 8);
  if (v === null) return { ok: false, reason: 'format' };
  if (v < MIN_KOINU) return { ok: false, reason: 'small' };
  if (v > MAX_KOINU) return { ok: false, reason: 'large' };
  return { ok: true, koinu: v };
}

export type FiatCheck = { ok: true; minor: bigint } | { ok: false; reason: 'format' | 'small' | 'large' };
export function parseFiat(text: string): FiatCheck {
  const v = parseScaled(text, 2);
  if (v === null) return { ok: false, reason: 'format' };
  if (v < 1n) return { ok: false, reason: 'small' };
  if (v > MAX_FIAT_MINOR) return { ok: false, reason: 'large' };
  return { ok: true, minor: v };
}

/** Koinu to fiat cents at a rate (priceE8 = fiat per DOGE x 1e8), rounded down: a total is never shown higher than it is. */
export function koinuToFiatMinor(koinu: bigint, priceE8: bigint): bigint {
  if (priceE8 <= 0n || koinu <= 0n) return 0n;
  return (koinu * priceE8) / 100_000_000_000_000n;
}

/** Fiat cents to koinu at a rate, half up (for "about N DOGE" next to a fiat goal). */
export function fiatMinorToKoinu(minor: bigint, priceE8: bigint): bigint {
  if (priceE8 <= 0n) throw new RangeError('rate must be positive');
  return (minor * 100_000_000_000_000n * 2n + priceE8) / (priceE8 * 2n);
}

/** Whole percent 0..100 of a goal, rounded down, never above 100 (0 when there is no goal). */
export function percentOf(part: bigint, goal: bigint): number {
  if (goal <= 0n || part <= 0n) return 0;
  if (part >= goal) return 100;
  return Number((part * 100n) / goal);
}

/** Exact share of the bar in tenths of a percent (0..1000), for a smooth bar width without floats in the maths. */
export function permilleOf(part: bigint, goal: bigint): number {
  if (goal <= 0n || part <= 0n) return 0;
  if (part >= goal) return 1000;
  return Number((part * 1000n) / goal);
}
