/** Copy-paste code for the owner's own website: the page in a frame, or a small link styled as a button. */
import type { DonatePage } from './codec.js';
import { onAccent } from './view.js';

/** Escapes text for an HTML attribute or text node in generated code. */
export function escHtml(v: string): string {
  return v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** The whole page in an iframe (embed mode hides the site's header and footer). */
export function frameSnippet(c: { url: string; page: DonatePage }): string {
  return `<iframe src="${escHtml(c.url + '&embed=1')}" title="${escHtml(c.page.name)}" width="420" height="760" style="border:0;max-width:100%;border-radius:16px" loading="lazy"></iframe>`;
}

/** A plain link that looks like a button, in the page's accent colour. No script. */
export function buttonSnippet(c: { url: string; page: DonatePage }, label = 'Donate in DOGE'): string {
  const bg = c.page.accent;
  const fg = onAccent(bg);
  return `<a href="${escHtml(c.url)}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 20px;border-radius:999px;background:${bg};color:${fg};font:700 16px/1 system-ui,sans-serif;text-decoration:none">${escHtml(label)}</a>`;
}
