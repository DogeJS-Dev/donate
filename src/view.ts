/** Pure helpers for what the donation page and the overlay show (tested without a DOM). */
import type { Goal } from './codec.js';
import type { Summary } from './donations.js';
import { fiatMinorToKoinu, formatDoge, formatDogeShort, formatFiat, koinuToFiatMinor, permilleOf } from './money.js';
import { t } from './strings.js';

export interface GoalView {
  /** "1,234 DOGE raised", "$98.72 raised", "At least ..." */
  big: string;
  /** "of 5,000 DOGE goal", "Goal: $1,000", "" */
  sub: string;
  /** Bar fill in tenths of a percent, or null for no bar. */
  permille: number | null;
  /** Whole percent for screen readers, or null. */
  percent: number | null;
  /** "about 5,150 DOGE at today's price" for a fiat goal, or "". */
  note: string;
  /** Compact form for the overlay: "1,234 of 5,000 DOGE". */
  compact: string;
}

export function dogeText(koinu: bigint): string {
  return `${formatDogeShort(koinu)} DOGE`;
}

/** The goal block. `priceE8` is the fiat price of one DOGE x 1e8 for a fiat goal (null when unknown). */
export function goalView(goal: Goal, s: Summary, priceE8: bigint | null): GoalView {
  const raisedDoge = dogeText(s.raised);
  const big = (amount: string): string => t(s.partial ? 'page.raisedAtLeast' : 'page.raised', { amount });
  if (goal.kind === 'none') return { big: big(raisedDoge), sub: '', permille: null, percent: null, note: '', compact: t('ov.raisedNoGoal', { amount: raisedDoge }) };
  if (goal.kind === 'doge') {
    const pm = permilleOf(s.raised, goal.koinu);
    const g = dogeText(goal.koinu);
    return { big: big(raisedDoge), sub: t('page.ofGoal', { goal: g }), permille: pm, percent: Math.floor(pm / 10), note: '', compact: t('ov.raised', { amount: formatDogeShort(s.raised), goal: g }) };
  }
  const goalText = formatFiat(goal.minor, goal.currency, true);
  if (priceE8 === null || priceE8 <= 0n) return { big: big(raisedDoge), sub: t('page.goalOnly', { goal: goalText }), permille: null, percent: null, note: '', compact: t('ov.raisedNoGoal', { amount: raisedDoge }) };
  const minor = koinuToFiatMinor(s.raised, priceE8);
  const pm = permilleOf(minor, goal.minor);
  const fiat = formatFiat(minor, goal.currency);
  return {
    big: big(fiat),
    sub: t('page.ofGoal', { goal: goalText }),
    permille: pm,
    percent: Math.floor(pm / 10),
    note: t('page.aboutDoge', { doge: formatDogeShort(s.raised) }),
    compact: t('ov.raised', { amount: fiat, goal: goalText }),
  };
}

/** "Goal 5,000 DOGE" / "Goal $1,000" for lists. */
export function goalLabel(goal: Goal): string {
  if (goal.kind === 'none') return '';
  return goal.kind === 'doge' ? dogeText(goal.koinu) : formatFiat(goal.minor, goal.currency, true);
}

/** How long ago, in plain words. */
export function ago(unixSeconds: number | undefined, nowMs: number): string {
  if (unixSeconds === undefined) return t('page.pending');
  const s = Math.max(0, Math.round(nowMs / 1000 - unixSeconds));
  if (s < 60) return t('time.justNow');
  if (s < 3600) return t('time.min', { n: Math.floor(s / 60) });
  if (s < 86400) return t('time.h', { n: Math.floor(s / 3600) });
  return t('time.d', { n: Math.floor(s / 86400) });
}

/** "14:05" style clock in the reader's own format. */
export function clockOf(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return new Date(ms).toISOString().slice(11, 16);
  }
}

/** Black or white text on an accent colour, whichever reads better (WCAG relative luminance). */
export function onAccent(hex: string): '#ffffff' | '#1b1407' {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const l = 0.2126 * (ch[0] as number) + 0.7152 * (ch[1] as number) + 0.0722 * (ch[2] as number);
  // contrast with white = 1.05/(l+0.05); with near-black (#1b1407, L~0.008) = (l+0.05)/0.058
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.058 ? '#ffffff' : '#1b1407';
}

/** The first letter or digit of a name, for the badge when there is no picture. */
export function initialOf(name: string): string {
  for (const ch of name) if (/[\p{L}\p{N}]/u.test(ch)) return ch.toLocaleUpperCase();
  return '';
}

/** Fiat goal shown also in DOGE for the maker: "about 12,500 DOGE today". */
export function fiatGoalInDoge(minor: bigint, priceE8: bigint): string {
  return formatDoge(fiatMinorToKoinu(minor, priceE8));
}
