import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN, t, setStrings } from '../src/index.js';

const SRC = join(__dirname, '../src');
const UI = readdirSync(SRC).filter((f) => f.endsWith('.ts') && f !== 'strings.ts' && f !== 'embed.ts');

describe('every visible word comes from the one table', () => {
  it('no UI file writes words straight into the page', () => {
    const bad: string[] = [];
    for (const f of UI) {
      const code = readFileSync(join(SRC, f), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/^\s*import /.test(l));
      for (const line of code) {
        // a text literal handed to el(...) as a child, or assigned as text/label
        for (const m of line.matchAll(/(?:textContent\s*=\s*|el\([^;]*?,\s*\{[^}]*\}\s*,\s*|'aria-label':\s*|placeholder:\s*)'([^']*[A-Za-z]{2,}[^']*)'/g)) {
          const s = m[1] as string;
          if (/^[a-z0-9-]+$/.test(s) || /^(DOGE|dn-|ov-|u-|ap-)/.test(s) || s.startsWith(' DOGE')) continue;
          bad.push(`${f}: ${s}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('the static pages say exactly what the table says', () => {
    const site = process.env['SITE_DIR'] ?? '../website/site';
    for (const page of ['donate/app/index.html', 'd/index.html']) {
      const p = join(site, page);
      if (!existsSync(p)) continue;
      const html = readFileSync(p, 'utf8');
      const unesc = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
      for (const m of html.matchAll(/<(\w+)[^>]*\sdata-t="([\w.]+)"[^>]*>([^<]*)</g)) {
        const k = m[2] as keyof typeof EN;
        expect(k in EN, `${page}: unknown key ${k}`).toBe(true);
        expect(unesc(m[3] as string), `${page}: ${k}`).toBe(EN[k]);
      }
      for (const m of html.matchAll(/(placeholder|aria-label)="([^"]*)"[^>]*data-t-(?:ph|aria)="([\w.]+)"/g)) expect(unesc(m[2] as string)).toBe(EN[m[3] as keyof typeof EN]);
    }
  });

  it('fills names and plurals, and another table can replace it', () => {
    expect(t('page.count', { n: 1 })).toBe('1 donation');
    expect(t('page.count', { n: 27 })).toBe('27 donations');
    expect(t('page.raised', { amount: '5 DOGE' })).toBe('5 DOGE raised');
    setStrings({ 'page.raised': '{amount} gesammelt' }, 'de');
    expect(t('page.raised', { amount: '5 DOGE' })).toBe('5 DOGE gesammelt');
    expect(t('page.recent')).toBe('Recent donations'); // missing keys fall back to English
    setStrings(EN, 'en');
  });
});
