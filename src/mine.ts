/**
 * "My pages": the donation pages made on this device (localStorage only). Every storage call is guarded: when
 * storage is blocked or full the list keeps working from memory for this visit and `ok` turns false.
 */
import { decodePage, MAX_FRAGMENT, SITE } from './codec.js';

export interface SavedPage {
  id: string;
  name: string;
  /** The fragment, version prefix included, no "#". */
  fragment: string;
  created: number;
  updated: number;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

export const MINE_KEY = 'dogejs.donate.mine';
export const MAX_SAVED = 200;
export const EXPORT_KIND = 'dogejs-donate-pages';

function isSaved(v: unknown): v is SavedPage {
  if (!v || typeof v !== 'object') return false;
  const s = v as Record<string, unknown>;
  return (
    typeof s.id === 'string' && /^[0-9a-f]{8,40}$/.test(s.id) &&
    typeof s.name === 'string' && s.name.length <= 200 &&
    typeof s.fragment === 'string' && s.fragment.length <= MAX_FRAGMENT && /^\d{1,3}\.[A-Za-z0-9_-]+$/.test(s.fragment) &&
    typeof s.created === 'number' && Number.isFinite(s.created) &&
    typeof s.updated === 'number' && Number.isFinite(s.updated)
  );
}

export function newId(): string {
  const a = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
  else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
}

export class PageStore {
  ok = true;
  private mem: string | null = null;
  constructor(private readonly storage: StorageLike | null, private readonly key = MINE_KEY) {
    if (!storage) this.ok = false;
  }
  private read(): string | null {
    if (this.mem !== null) return this.mem;
    if (!this.storage) return null;
    try {
      return this.storage.getItem(this.key);
    } catch {
      this.ok = false;
      return null;
    }
  }
  list(): SavedPage[] {
    const t = this.read();
    if (!t) return [];
    try {
      const v: unknown = JSON.parse(t);
      return Array.isArray(v) ? v.filter(isSaved) : [];
    } catch {
      return [];
    }
  }
  get(id: string): SavedPage | undefined {
    return this.list().find((p) => p.id === id);
  }
  private write(items: SavedPage[]): boolean {
    const text = JSON.stringify(items.slice(0, MAX_SAVED));
    this.mem = text;
    if (!this.storage) return false;
    try {
      this.storage.setItem(this.key, text);
      return true;
    } catch {
      this.ok = false;
      return false;
    }
  }
  /** Adds at the top, or replaces the entry with the same id in place. Returns whether storage kept it. */
  put(item: SavedPage): boolean {
    const list = this.list();
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item;
    else list.unshift(item);
    return this.write(list);
  }
  /** Removes an entry; returns it with its position, for Undo. */
  remove(id: string): { item: SavedPage; index: number } | null {
    const list = this.list();
    const index = list.findIndex((x) => x.id === id);
    if (index < 0) return null;
    const [item] = list.splice(index, 1);
    this.write(list);
    return { item: item as SavedPage, index };
  }
  restore(r: { item: SavedPage; index: number }): void {
    const list = this.list().filter((x) => x.id !== r.item.id);
    list.splice(Math.min(r.index, list.length), 0, r.item);
    this.write(list);
  }
  duplicate(id: string, name: (old: string) => string, now = Date.now()): SavedPage | null {
    const list = this.list();
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const src = list[i] as SavedPage;
    const copy: SavedPage = { ...src, id: newId(), name: name(src.name), created: now, updated: now };
    list.splice(i, 0, copy);
    this.write(list);
    return copy;
  }
  /** The export file (JSON): name, full link and dates of every page. */
  exportJson(site = SITE): string {
    return JSON.stringify({ kind: EXPORT_KIND, version: 1, pages: this.list().map((p) => ({ name: p.name, link: `${site}/d/#${p.fragment}`, created: new Date(p.created).toISOString() })) }, null, 2);
  }
  /**
   * Adds the pages of an export file that are not in the list yet (same link = same page). Each link must
   * decode as a valid donation page. Returns how many were added, or null when the file is not an export.
   */
  importJson(text: string, now = Date.now()): number | null {
    let v: unknown;
    try {
      v = JSON.parse(text);
    } catch {
      return null;
    }
    const o = v as { kind?: unknown; pages?: unknown };
    if (!o || o.kind !== EXPORT_KIND || !Array.isArray(o.pages) || o.pages.length > 1000) return null;
    const list = this.list();
    const have = new Set(list.map((p) => p.fragment));
    const add: SavedPage[] = [];
    for (const p of o.pages as unknown[]) {
      const link = (p as { link?: unknown })?.link;
      if (typeof link !== 'string') continue;
      const i = link.indexOf('#');
      const frag = i >= 0 ? link.slice(i + 1).split('&')[0] ?? '' : '';
      const r = decodePage(frag);
      if (!r.ok || have.has(frag)) continue;
      have.add(frag);
      const c = Date.parse(String((p as { created?: unknown }).created ?? ''));
      add.push({ id: newId(), name: r.page.name, fragment: frag, created: Number.isFinite(c) ? c : now, updated: now });
    }
    if (add.length) this.write([...add, ...list]);
    return add.length;
  }
}
