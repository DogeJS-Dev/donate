/**
 * The visitor's choice about the free public service on DogeJS pay, tip and donation pages: on unless turned
 * off. The same key as @dogejs/links, so one choice covers all of them.
 */
import { browserStorage, type StorageLike } from '../shared/storage.js';

export const FREE_KEY = 'dogejs.links.free-service';
let memory: boolean | undefined;

export function freeAllowed(storage: StorageLike | null = browserStorage('dogejs.donate.probe')): boolean {
  if (memory !== undefined) return memory;
  try {
    return storage?.getItem(FREE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setFreeAllowed(on: boolean, storage: StorageLike | null = browserStorage('dogejs.donate.probe')): void {
  memory = on;
  try {
    if (on) storage?.removeItem(FREE_KEY);
    else storage?.setItem(FREE_KEY, 'off');
  } catch {
    /* kept in memory for this visit */
  }
}
