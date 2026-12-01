import { describe, expect, it } from 'vitest';
import { decodePage, encodePage, formatOverlayOptions, isPictureData, isPictureUrl, MAX_FRAGMENT, OVERLAY_DEFAULTS, parseOverlayOptions, splitHash, overlayUrl, type DonatePage } from '../src/index.js';
import { packFragment } from '../shared/fragment.js';
import { base } from './fixtures.js';

const A = 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5';
const D = 100_000_000n;
// a real 1x1 WebP (RIFF....WEBP)
const WEBP = 'data:image/webp;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=';

const raw = (arr: unknown[]) => packFragment(1, arr);
const fields = (p: Partial<Record<number, unknown>>) => {
  const a: unknown[] = ['m', A, 'Name', '', 'd', '100', ['10'], '#c98a00', '', 0, '', 'l', ''];
  for (const [k, v] of Object.entries(p)) a[Number(k)] = v;
  return raw(a);
};

describe('link encoding', () => {
  it('round-trips every kind of page exactly', () => {
    const pages: DonatePage[] = [
      base,
      { ...base, goal: { kind: 'none' }, amounts: [1_000_000n], since: 0, theme: 'dark', thanks: '' },
      { ...base, goal: { kind: 'fiat', currency: 'EUR', minor: 125_050n }, picture: WEBP },
      { ...base, goal: { kind: 'doge', koinu: 1_000_000_000n * D }, picture: 'https://cdn.example.org/logo.png', server: 'https://esplora.example.org/api', name: 'Ж Café 🐕 救援' },
      { ...base, amounts: [123_456_789n, 1n * D + 1n] },
    ];
    for (const p of pages) {
      const f = encodePage(p);
      const r = decodePage(f);
      expect(r).toEqual({ ok: true, page: p });
      expect(decodePage('#' + f)).toEqual({ ok: true, page: p });
      expect(encodePage((r as { page: DonatePage }).page)).toBe(f);
      expect(f).toMatch(/^1\.[A-Za-z0-9_-]+$/);
    }
  });

  it('refuses damaged, cut and foreign links', () => {
    const f = encodePage(base);
    expect(decodePage(f.slice(0, -3)).ok).toBe(false);
    expect(decodePage(f.slice(0, -1) + (f.endsWith('A') ? 'B' : 'A')).ok).toBe(false);
    expect(decodePage('2' + f.slice(1)).ok).toBe(false);
    expect(decodePage('')).toEqual({ ok: false, reason: 'empty' });
    expect(decodePage('1.' + 'A'.repeat(MAX_FRAGMENT))).toEqual({ ok: false, reason: 'too long' });
    expect(decodePage(raw(['m', A]))).toEqual({ ok: false, reason: 'wrong shape' });
    expect(decodePage(fields({ 0: 't' })).ok).toBe(false);
    expect(decodePage(fields({ 1: 'nUCAGGgZEPN1QyknmQe1oAku817bQAFKFt' }))).toEqual({ ok: false, reason: 'address' });
    expect(decodePage(fields({ 1: A.slice(0, -1) + 'X' }))).toEqual({ ok: false, reason: 'address' });
    expect(decodePage(fields({}))).toMatchObject({ ok: true });
  });

  it('checks every field and never lets markup or tricks through', () => {
    expect(decodePage(fields({ 2: '' }))).toEqual({ ok: false, reason: 'text' });
    expect(decodePage(fields({ 2: 'x'.repeat(61) }))).toEqual({ ok: false, reason: 'text' });
    const r = decodePage(fields({ 2: '<img src=x onerror=alert(1)>Help‮dogs', 3: 'a\u0000b<script>' }));
    expect(r.ok && r.page.name).toBe('img src=x onerror=alert(1)Helpdogs');
    expect(r.ok && r.page.about).toBe('abscript');
    expect(decodePage(fields({ 4: 'd', 5: '0.001' })).ok).toBe(false); // below dust
    expect(decodePage(fields({ 4: 'd', 5: '100.0' })).ok).toBe(false); // not canonical
    expect(decodePage(fields({ 4: 'd', 5: '1e3' })).ok).toBe(false);
    expect(decodePage(fields({ 4: 'XYZ', 5: '10' })).ok).toBe(false);
    expect(decodePage(fields({ 4: '', 5: '10' })).ok).toBe(false);
    expect(decodePage(fields({ 6: [] })).ok).toBe(false);
    expect(decodePage(fields({ 6: ['1', '2', '3', '4', '5'] })).ok).toBe(false);
    expect(decodePage(fields({ 6: [10] })).ok).toBe(false);
    expect(decodePage(fields({ 7: 'red' })).ok).toBe(false);
    expect(decodePage(fields({ 7: '#C98A00' })).ok).toBe(false);
    expect(decodePage(fields({ 7: '#000;background:url(x)' })).ok).toBe(false);
    expect(decodePage(fields({ 9: 5 })).ok).toBe(false);
    expect(decodePage(fields({ 9: '0' })).ok).toBe(false);
    expect(decodePage(fields({ 11: 'x' })).ok).toBe(false);
    expect(decodePage(fields({ 12: 'http://evil.example' })).ok).toBe(false);
    expect(decodePage(fields({ 12: 'https://a.example/x?y=1' })).ok).toBe(false);
  });

  it('accepts only real pictures: no SVG, no scripts, no wrong bytes', () => {
    expect(isPictureData(WEBP)).toBe(true);
    for (const bad of [
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'data:text/html;base64,PHNjcmlwdD4=',
      'data:image/png;base64,UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAwA0JaQAA3AA/vuUAAA=', // WebP bytes labelled PNG
      'data:image/webp;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
      'javascript:alert(1)',
      'data:image/webp;base64,' + 'A'.repeat(2000),
    ]) {
      expect(isPictureData(bad)).toBe(false);
      expect(decodePage(fields({ 10: bad })).ok).toBe(false);
    }
    expect(isPictureUrl('https://cdn.example.org/a.png')).toBe(true);
    for (const bad of ['http://cdn.example.org/a.png', 'https://u:p@cdn.example.org/a.png', 'https://x.example/a b.png', 'https://x.example/"onerror="x', 'javascript:alert(1)', '//x.example/a.png']) {
      expect(isPictureUrl(bad)).toBe(false);
    }
  });
});

describe('options after the page', () => {
  it('splits the hash and reads overlay options with safe bounds', () => {
    const f = encodePage(base);
    const { page, opts } = splitHash(`#${f}&w=9999&pos=top&theme=light&sound=1&motion=reduced&bar=0&min=10&test=1&evil=<b>`);
    expect(page).toBe(f);
    const o = parseOverlayOptions(opts);
    expect(o).toEqual({ width: 1920, pos: 'top', theme: 'light', sound: true, reduced: true, bar: false, min: 10n * D, test: true });
    expect(parseOverlayOptions(splitHash(`#${f}&w=abc&pos=left&theme=<x>`).opts)).toEqual(OVERLAY_DEFAULTS);
    expect(parseOverlayOptions(splitHash(`#${f}&w=10`).opts).width).toBe(240); // too small: clamped to the minimum
  });
  it('writes only the options that differ, and they read back the same', () => {
    expect(formatOverlayOptions(OVERLAY_DEFAULTS)).toBe('');
    const o = { ...OVERLAY_DEFAULTS, width: 600, theme: 'clear' as const, sound: true, min: 5n * D };
    const url = overlayUrl('1.abc', o);
    expect(url).toBe('https://dogejs.com/d/overlay/#1.abc&w=600&theme=clear&sound=1&min=5');
    expect(parseOverlayOptions(splitHash(url.split('#')[1] as string).opts)).toEqual(o);
  });
});
