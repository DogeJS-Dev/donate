/**
 * The donation page link. Everything after `#` stays in the browser and never reaches a server:
 *
 *   https://dogejs.com/d/#1.<base64url(JSON array + CRC-32)>[&option=value...]
 *
 * The envelope is shared/fragment.ts. The options after "&" are display settings (embed mode on /d/, size and
 * theme on /d/overlay/) and are never part of the page itself. Anyone can make or change a link, so every
 * field is checked here and the page shows text only as text, and the address in full.
 */
import { addressNetwork } from '../shared/address.js';
import { packFragment, unpackFragment, fromBase64Url } from '../shared/fragment.js';
import { cleanClip, linkText } from '../shared/plain-text.js';
import { validateServerUrl } from '../shared/servers.js';
import { dogePlain, formatScaled, isFiat, MAX_FIAT_MINOR, MAX_KOINU, MIN_KOINU, parseScaled, type Fiat } from './money.js';

export const VERSION = 1;
/** Longest fragment made or accepted (a small picture inside the link included). */
export const MAX_FRAGMENT = 3000;
/** Longest picture kept inside the link, as a data: URL. */
export const MAX_PICTURE_DATA = 1600;
export const MAX_PICTURE_URL = 300;
export const MAX_AMOUNTS = 4;
/** Earliest and latest campaign start (unix seconds). */
export const MIN_SINCE = 1_356_998_400; // 2013-01-01
export const MAX_SINCE = 4_102_444_800; // 2100-01-01

export const LIMITS = { name: 60, about: 280, thanks: 140 } as const;

export type Goal = { kind: 'none' } | { kind: 'doge'; koinu: bigint } | { kind: 'fiat'; currency: Fiat; minor: bigint };
export type Theme = 'light' | 'dark';

export interface DonatePage {
  /** Main network address that receives the donations. */
  address: string;
  /** Name of the cause. Required. */
  name: string;
  /** Short description, may be empty. */
  about: string;
  goal: Goal;
  /** One to four suggested amounts, koinu. */
  amounts: bigint[];
  /** Accent colour, "#rrggbb" (lower case). */
  accent: string;
  /** Thank-you message shown when a donation arrives while the page is open; empty = the standard one. */
  thanks: string;
  /** Only donations from this time count (unix seconds); 0 counts everything the address ever received. */
  since: number;
  /** "" none; a small picture as a data: URL; or an https:// picture the owner hosts. */
  picture: string;
  theme: Theme;
  /** Optional Esplora-style server of the owner's for the totals; "" uses the free public service. */
  server: string;
}

export const ACCENTS = ['#c98a00', '#1f8a5b', '#2463c7', '#c2366b', '#7444c4', '#2b2118'] as const;
export const DEFAULT_ACCENT = ACCENTS[0];
export const DEFAULT_AMOUNTS: readonly bigint[] = [10n, 25n, 50n, 100n].map((d) => d * 100_000_000n);

export function isAccent(v: unknown): v is string {
  return typeof v === 'string' && /^#[0-9a-f]{6}$/.test(v);
}

/** Picture checks (shared by the maker and the decoder). */
export type PictureKind = 'none' | 'data' | 'url';
export function pictureKind(v: unknown): PictureKind | null {
  if (v === '') return 'none';
  if (typeof v !== 'string') return null;
  if (v.startsWith('data:')) return isPictureData(v) ? 'data' : null;
  return isPictureUrl(v) ? 'url' : null;
}

const MAGIC: Record<string, (b: Uint8Array) => boolean> = {
  webp: (b) => b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50,
  jpeg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
};

/** A WebP, JPEG or PNG as base64 in a data: URL, at most MAX_PICTURE_DATA characters, whose bytes really start like that format. Never SVG. */
export function isPictureData(v: string): boolean {
  if (v.length > MAX_PICTURE_DATA) return false;
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
  if (!m) return false;
  const b64 = (m[2] as string).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
  const bytes = fromBase64Url(b64);
  return !!bytes && (MAGIC[m[1] as string] as (b: Uint8Array) => boolean)(bytes);
}

/** An https:// picture address: no user name or password, no spaces or quotes, at most MAX_PICTURE_URL characters. */
export function isPictureUrl(v: string): boolean {
  if (v.length > MAX_PICTURE_URL || /[\s"'<>\\`]/.test(v)) return false;
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return false;
  }
  return u.protocol === 'https:' && !u.username && !u.password && !!u.hostname && u.href === v;
}

/** Fields: ["m", address, name, about, goalKind ("" | "d" | currency), goalText, [amounts], accent, thanks, since, picture, theme ("l" | "d"), server] */
export function encodePage(p: DonatePage): string {
  const g = p.goal;
  const kind = g.kind === 'none' ? '' : g.kind === 'doge' ? 'd' : g.currency;
  const text = g.kind === 'doge' ? dogePlain(g.koinu) : g.kind === 'fiat' ? formatScaled(g.minor, 2, 0) : '';
  return packFragment(VERSION, ['m', p.address, p.name, p.about, kind, text, p.amounts.map(dogePlain), p.accent, p.thanks, p.since, p.picture, p.theme === 'dark' ? 'd' : 'l', p.server]);
}

export type Fail = { ok: false; reason: string };
export type PageResult = { ok: true; page: DonatePage } | Fail;

function amountField(v: unknown): bigint | null {
  if (typeof v !== 'string') return null;
  const k = parseScaled(v, 8);
  if (k === null || k < MIN_KOINU || k > MAX_KOINU || dogePlain(k) !== v) return null;
  return k;
}

export function decodePage(fragment: unknown): PageResult {
  const u = unpackFragment(fragment, [VERSION], MAX_FRAGMENT);
  if (!u.ok) return u;
  const v = u.value;
  if (v.length !== 13) return { ok: false, reason: 'wrong shape' };
  const [net, address, name, about, gk, gt, amounts, accent, thanks, since, picture, theme, server] = v;
  if (net !== 'm') return { ok: false, reason: 'network' };
  if (typeof address !== 'string' || addressNetwork(address) !== 'mainnet' || address.trim() !== address) return { ok: false, reason: 'address' };
  const nm = linkText(name, LIMITS.name);
  const ab = linkText(about, LIMITS.about);
  const th = linkText(thanks, LIMITS.thanks);
  if (nm === null || ab === null || th === null || nm === '') return { ok: false, reason: 'text' };
  let goal: Goal;
  if (gk === '') {
    if (gt !== '') return { ok: false, reason: 'goal' };
    goal = { kind: 'none' };
  } else if (gk === 'd') {
    const k = amountField(gt);
    if (k === null) return { ok: false, reason: 'goal' };
    goal = { kind: 'doge', koinu: k };
  } else if (isFiat(gk) && typeof gt === 'string') {
    const m = parseScaled(gt, 2);
    if (m === null || m < 1n || m > MAX_FIAT_MINOR || formatScaled(m, 2, 0) !== gt) return { ok: false, reason: 'goal' };
    goal = { kind: 'fiat', currency: gk, minor: m };
  } else return { ok: false, reason: 'goal' };
  if (!Array.isArray(amounts) || amounts.length < 1 || amounts.length > MAX_AMOUNTS) return { ok: false, reason: 'amounts' };
  const am: bigint[] = [];
  for (const a of amounts) {
    const k = amountField(a);
    if (k === null) return { ok: false, reason: 'amounts' };
    am.push(k);
  }
  if (!isAccent(accent)) return { ok: false, reason: 'accent' };
  if (typeof since !== 'number' || !Number.isInteger(since) || (since !== 0 && (since < MIN_SINCE || since > MAX_SINCE))) return { ok: false, reason: 'since' };
  if (pictureKind(picture) === null) return { ok: false, reason: 'picture' };
  if (theme !== 'l' && theme !== 'd') return { ok: false, reason: 'theme' };
  let srv = '';
  if (server !== '') {
    if (typeof server !== 'string' || server.length > 200) return { ok: false, reason: 'server' };
    const c = validateServerUrl(server);
    if (!c.ok || c.url !== server) return { ok: false, reason: 'server' };
    srv = server;
  }
  return {
    ok: true,
    page: { address, name: nm, about: ab, goal, amounts: am, accent, thanks: th, since, picture: picture as string, theme: theme === 'd' ? 'dark' : 'light', server: srv },
  };
}

/** Cleans the maker's text the way decoding will, so the preview is exactly what visitors see. */
export function cleanField(s: string, max: number): string {
  return cleanClip(s, max);
}

/* ---------- options after the page: "#1.xxxx&embed=1" ---------- */

/** Splits a location hash into the page part and its options. Unknown or repeated options are ignored, never an error. */
export function splitHash(hash: string): { page: string; opts: Map<string, string> } {
  const h = (hash ?? '').replace(/^#/, '');
  const [page, ...rest] = h.split('&');
  const opts = new Map<string, string>();
  for (const r of rest.slice(0, 20)) {
    const i = r.indexOf('=');
    const k = (i < 0 ? r : r.slice(0, i)).slice(0, 20);
    const val = (i < 0 ? '' : r.slice(i + 1)).slice(0, 40);
    if (/^[a-z]+$/.test(k) && !opts.has(k)) opts.set(k, val);
  }
  return { page: page ?? '', opts };
}

export type OverlayPos = 'top' | 'bottom';
export type OverlayTheme = 'dark' | 'light' | 'clear';
export interface OverlayOptions {
  /** Width in CSS pixels (240-1920). */
  width: number;
  /** Where the goal bar sits; the alert appears on the other side of it. */
  pos: OverlayPos;
  theme: OverlayTheme;
  /** A short chime with each alert. */
  sound: boolean;
  /** Fewer moving parts (also on when the computer asks for reduced motion). */
  reduced: boolean;
  /** Show the goal bar (alerts appear either way). */
  bar: boolean;
  /** Alert only for donations of at least this many koinu (0 = every donation). */
  min: bigint;
  /** Shows the "Test alert" button. */
  test: boolean;
}

export const OVERLAY_DEFAULTS: OverlayOptions = { width: 480, pos: 'bottom', theme: 'dark', sound: false, reduced: false, bar: true, min: 0n, test: false };
export const OVERLAY_MIN_WIDTH = 240;
export const OVERLAY_MAX_WIDTH = 1920;

export function parseOverlayOptions(opts: Map<string, string>): OverlayOptions {
  const o: OverlayOptions = { ...OVERLAY_DEFAULTS };
  const w = opts.get('w');
  if (w !== undefined && /^\d{2,4}$/.test(w)) o.width = Math.min(OVERLAY_MAX_WIDTH, Math.max(OVERLAY_MIN_WIDTH, Number(w)));
  const pos = opts.get('pos');
  if (pos === 'top' || pos === 'bottom') o.pos = pos;
  const th = opts.get('theme');
  if (th === 'dark' || th === 'light' || th === 'clear') o.theme = th;
  o.sound = opts.get('sound') === '1';
  o.reduced = opts.get('motion') === 'reduced';
  o.bar = opts.get('bar') !== '0';
  const min = opts.get('min');
  if (min !== undefined) {
    const k = parseScaled(min, 8);
    if (k !== null && k <= MAX_KOINU) o.min = k;
  }
  o.test = opts.get('test') === '1';
  return o;
}

/** "&w=600&theme=light..." with only the options that differ from the defaults. */
export function formatOverlayOptions(o: OverlayOptions): string {
  const parts: string[] = [];
  if (o.width !== OVERLAY_DEFAULTS.width) parts.push(`w=${o.width}`);
  if (o.pos !== OVERLAY_DEFAULTS.pos) parts.push(`pos=${o.pos}`);
  if (o.theme !== OVERLAY_DEFAULTS.theme) parts.push(`theme=${o.theme}`);
  if (o.sound) parts.push('sound=1');
  if (o.reduced) parts.push('motion=reduced');
  if (!o.bar) parts.push('bar=0');
  if (o.min > 0n) parts.push(`min=${dogePlain(o.min)}`);
  if (o.test) parts.push('test=1');
  return parts.map((p) => '&' + p).join('');
}

/** Where made links point: always the real site, so a link made anywhere works for whoever gets it. */
export const SITE = 'https://dogejs.com';
export const pageUrl = (fragment: string, site = SITE): string => `${site}/d/#${fragment}`;
export const overlayUrl = (fragment: string, o: OverlayOptions, site = SITE): string => `${site}/d/overlay/#${fragment}${formatOverlayOptions(o)}`;
/** The same page without its picture (for QR codes, which must stay short enough to scan). */
export function withoutPicture(p: DonatePage): DonatePage {
  return { ...p, picture: '' };
}
