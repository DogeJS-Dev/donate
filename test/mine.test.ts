import { describe, expect, it } from 'vitest';
import { encodePage, PageStore, buttonSnippet, frameSnippet, paymentUri, explorerTx } from '../src/index.js';
import { base } from './fixtures.js';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
const item = (id: string, name: string) => ({ id, name, fragment: encodePage({ ...base, name }), created: 1, updated: 1 });

describe('My pages', () => {
  it('edit in place, duplicate, delete with undo at the same place', () => {
    const s = new PageStore(mem());
    s.put(item('aaaaaaaa', 'One'));
    s.put(item('bbbbbbbb', 'Two'));
    s.put(item('cccccccc', 'Three'));
    s.put({ ...item('bbbbbbbb', 'Two edited') });
    expect(s.list().map((x) => x.name)).toEqual(['Three', 'Two edited', 'One']);
    const copy = s.duplicate('aaaaaaaa', (n) => `${n} (copy)`);
    expect(copy?.name).toBe('One (copy)');
    expect(s.list().map((x) => x.name)).toEqual(['Three', 'Two edited', 'One (copy)', 'One']);
    const r = s.remove('bbbbbbbb');
    expect(s.list()).toHaveLength(3);
    s.restore(r!);
    expect(s.list().map((x) => x.name)).toEqual(['Three', 'Two edited', 'One (copy)', 'One']);
  });
  it('export and import: valid links only, no duplicates, other files refused', () => {
    const a = new PageStore(mem());
    a.put(item('aaaaaaaa', 'One'));
    a.put(item('bbbbbbbb', 'Two'));
    const file = a.exportJson();
    const b = new PageStore(mem());
    expect(b.importJson(file)).toBe(2);
    expect(b.importJson(file)).toBe(0);
    expect(b.list().map((x) => x.name).sort()).toEqual(['One', 'Two']);
    expect(b.importJson('{"kind":"other"}')).toBeNull();
    expect(b.importJson('not json')).toBeNull();
    expect(b.importJson(JSON.stringify({ kind: 'dogejs-donate-pages', pages: [{ link: 'https://dogejs.com/d/#1.AAAA' }, { link: 5 }] }))).toBe(0);
  });
  it('keeps working in memory when storage is blocked', () => {
    const s = new PageStore({ getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => undefined });
    expect(s.put(item('aaaaaaaa', 'One'))).toBe(false);
    expect(s.ok).toBe(false);
    expect(s.list()).toHaveLength(1);
  });
});

describe('links and code made for the owner', () => {
  it('payment links and explorer links', () => {
    expect(paymentUri(base.address, 2_500_000_000n, 'Riverside & Co')).toBe(`dogecoin:${base.address}?amount=25&label=Riverside%20%26%20Co`);
    expect(paymentUri(base.address, null)).toBe(`dogecoin:${base.address}`);
    expect(explorerTx('a'.repeat(64))).toBe('https://dogechain.com/tx/' + 'a'.repeat(64));
    expect(explorerTx('"><script>')).toBe('https://dogechain.com/tx/');
  });
  it('embed code escapes the name', () => {
    const c = { url: 'https://dogejs.com/d/#1.x', page: { ...base, name: 'A "quoted" <b>name</b>' } };
    expect(frameSnippet(c)).toContain('title="A &quot;quoted&quot; &lt;b&gt;name&lt;/b&gt;"');
    expect(frameSnippet(c)).toContain('src="https://dogejs.com/d/#1.x&amp;embed=1"');
    expect(buttonSnippet(c)).toContain('background:#c98a00;color:#1b1407');
  });
});
