/**
 * The static words in the HTML pages come from the same table: an element with data-t="key" gets the text,
 * data-t-ph the placeholder, data-t-aria the aria-label, data-t-title the title. (The HTML carries the English
 * text too, so the page reads well before the script runs; a test checks that both say the same.)
 */
import { EN, t, type StringKey } from './strings.js';

const isKey = (k: string | null): k is StringKey => !!k && k in EN;

export function applyStrings(root: ParentNode = document): void {
  root.querySelectorAll<HTMLElement>('[data-t]').forEach((n) => {
    const k = n.getAttribute('data-t');
    if (isKey(k)) n.textContent = t(k);
  });
  for (const [attr, target] of [['data-t-ph', 'placeholder'], ['data-t-aria', 'aria-label'], ['data-t-title', 'title']] as const) {
    root.querySelectorAll<HTMLElement>(`[${attr}]`).forEach((n) => {
      const k = n.getAttribute(attr);
      if (isKey(k)) n.setAttribute(target, t(k));
    });
  }
}
