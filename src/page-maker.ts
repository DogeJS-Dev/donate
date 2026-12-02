// /donate/app/ : the donation page maker. One main action (Create page); everything else behind "More options".
import { addressHint, addressNetwork } from '../shared/address.js';
import { byId, clear, copyWithFlash, downloadBlob, downloadText, el, flashButton, setSvg, wireDialog } from '../shared/dom.js';
import { fetchQuote } from '../shared/rate.js';
import { qrPngBlob, qrSvg } from '../shared/qr.js';
import { looksSecret } from '../shared/secrets.js';
import { browserStorage } from '../shared/storage.js';
import { validateServerUrl } from '../shared/servers.js';
import {
  ACCENTS, cleanField, decodePage, DEFAULT_ACCENT, DEFAULT_AMOUNTS, encodePage, isAccent, isPictureData, isPictureUrl,
  LIMITS, MAX_AMOUNTS, MAX_FRAGMENT, MAX_PICTURE_DATA, OVERLAY_DEFAULTS, overlayUrl, pageUrl, SITE, withoutPicture,
  type DonatePage, type Goal, type OverlayOptions, type Theme,
} from './codec.js';
import { applyStrings } from './i18n-dom.js';
import { newId, PageStore, type SavedPage } from './mine.js';
import { FIAT_CURRENCIES, formatDoge, formatFiat, isFiat, parseDoge, parseFiat } from './money.js';
import { renderPage } from './render.js';
import { EN, t, type StringKey } from './strings.js';
import { clockOf, fiatGoalInDoge, goalLabel } from './view.js';
import { buttonSnippet, frameSnippet } from './embed.js';

applyStrings();
// the words of the Simple | Advanced switch and the guided steps (/forms.js reads them from here):
// data-t-ask / data-t-yay give Doge's question and reaction for a step (data-fx-ask / data-fx-yay)
{
  for (const [from, to] of [['data-t-ask', 'data-fx-ask'], ['data-t-yay', 'data-fx-yay']] as const) {
    document.querySelectorAll<HTMLElement>(`[${from}]`).forEach((n) => {
      const k = n.getAttribute(from);
      if (k && k in EN) n.setAttribute(to, t(k as StringKey));
    });
  }
  const node = document.querySelector('script[data-fx-strings]');
  if (node) {
    const keys = ['modeLabel', 'simple', 'advanced', 'next', 'back', 'skip', 'finish', 'step', 'count', 'progress', 'ok', 'more', 'moreGo', 'change', 'fixAdv', 'yays', 'ready', 'readySay'] as const;
    node.textContent = JSON.stringify(Object.fromEntries(keys.map((k) => [k, t(`flow.${k}` as StringKey)])));
  }
}
const store = new PageStore(browserStorage('dogejs.donate.probe'));
const $ = <T extends HTMLElement = HTMLElement>(id: string): T => byId<T>(id);

const f = {
  name: $<HTMLInputElement>('name'),
  nameState: $('name-state'),
  addr: $<HTMLInputElement>('addr'),
  addrState: $('addr-state'),
  about: $<HTMLTextAreaElement>('about'),
  aboutCount: $('about-count'),
  goal: $<HTMLInputElement>('goal'),
  goalUnit: $<HTMLSelectElement>('goal-unit'),
  goalState: $('goal-state'),
  picFile: $<HTMLInputElement>('pic-file'),
  picUrl: $<HTMLInputElement>('pic-url'),
  picState: $('pic-state'),
  picThumb: $('pic-thumb'),
  picRemove: $<HTMLButtonElement>('pic-remove'),
  amounts: Array.from({ length: MAX_AMOUNTS }, (_, i) => $<HTMLInputElement>(`amt${i + 1}`)),
  amtState: $('amt-state'),
  palette: $('palette'),
  custom: $<HTMLInputElement>('accent-custom'),
  thanks: $<HTMLInputElement>('thanks'),
  since: $<HTMLInputElement>('since'),
  sinceAll: $<HTMLInputElement>('since-all'),
  themeLight: $<HTMLInputElement>('theme-l'),
  themeDark: $<HTMLInputElement>('theme-d'),
  server: $<HTMLInputElement>('server'),
  serverState: $('server-state'),
};
const createBtn = $<HTMLButtonElement>('create');
const result = $('result');
const preview = $('preview');
const previewEmpty = $('preview-empty');
const editNote = $('edit-note');

let address = '';
let accent: string = DEFAULT_ACCENT;
let picture = ''; // data: picture made from a chosen file
let editingId = '';
let shown = false;
let current: { page: DonatePage; fragment: string; url: string; qrUrl: string } | null = null;
let price: { cur: string; e8: bigint } | null = null;

function setState(node: HTMLElement, text: string, kind?: 'ok' | 'bad'): void {
  node.textContent = text;
  node.className = 'u-help ap-state' + (kind ? ' u-' + kind : '');
}

/* ---------- address (typed, pasted or scanned) ---------- */
function checkAddress(): void {
  let v = f.addr.value.trim();
  if (looksSecret(v)) {
    f.addr.value = '';
    v = '';
    setState(f.addrState, t('mk.addrSecret'), 'bad');
    address = '';
    return rebuild();
  }
  if (!v) {
    setState(f.addrState, t('mk.addrHelp'));
    address = '';
  } else {
    const net = addressNetwork(v);
    if (net === 'mainnet') {
      setState(f.addrState, t('mk.addrOk'), 'ok');
      address = v;
    } else {
      setState(f.addrState, net === 'testnet' ? t('mk.addrTest') : addressHint(v), 'bad');
      address = '';
    }
  }
  rebuild();
}
f.addr.addEventListener('input', checkAddress);

/* ---------- accent palette ---------- */
for (const c of ACCENTS) {
  const b = el('button', { type: 'button', role: 'radio', class: 'dn-sw', 'aria-checked': 'false', 'aria-label': c, title: c });
  b.style.setProperty('--sw', c);
  b.addEventListener('click', () => pickAccent(c, true));
  f.palette.append(b);
}
function pickAccent(c: string, focus: boolean): void {
  accent = c;
  f.custom.value = c;
  for (const b of Array.from(f.palette.children) as HTMLElement[]) {
    const on = b.getAttribute('aria-label') === c;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on || (!ACCENTS.includes(c as (typeof ACCENTS)[number]) && b === f.palette.firstChild) ? 0 : -1;
    if (on && focus) b.focus();
  }
  rebuild();
}
f.palette.addEventListener('keydown', (e) => {
  const d = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
  if (!d) return;
  e.preventDefault();
  const i = Math.max(0, ACCENTS.indexOf(accent as (typeof ACCENTS)[number]));
  pickAccent(ACCENTS[(i + d + ACCENTS.length) % ACCENTS.length] as string, true);
});
f.custom.addEventListener('input', () => {
  const v = f.custom.value.toLowerCase();
  if (isAccent(v)) pickAccent(v, false);
});

/* ---------- picture: shrunk on this device until it fits inside the link ---------- */
async function shrink(file: File): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('bad image'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) return null;
    const sx = (img.naturalWidth - side) / 2;
    const sy = (img.naturalHeight - side) / 2;
    for (const px of [96, 80, 64, 48]) {
      const c = document.createElement('canvas');
      c.width = c.height = px;
      const g = c.getContext('2d');
      if (!g) return null;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, px, px);
      g.drawImage(img, sx, sy, side, side, 0, 0, px, px);
      for (const type of ['image/webp', 'image/jpeg']) {
        for (const q of [0.72, 0.55, 0.4]) {
          const d = c.toDataURL(type, q);
          if (d.startsWith(`data:${type};`) && isPictureData(d)) return d;
        }
      }
    }
    return '';
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
f.picFile.addEventListener('change', async () => {
  const file = f.picFile.files?.[0];
  f.picFile.value = '';
  if (!file) return;
  const d = await shrink(file);
  if (d === null) setState(f.picState, t('adv.pictureBad'), 'bad');
  else if (d === '') setState(f.picState, t('adv.pictureTooBig'), 'bad');
  else {
    picture = d;
    f.picUrl.value = '';
  }
  drawPicture();
  rebuild();
});
f.picUrl.addEventListener('input', () => {
  if (f.picUrl.value.trim()) picture = '';
  drawPicture();
  rebuild();
});
f.picRemove.addEventListener('click', () => {
  picture = '';
  f.picUrl.value = '';
  drawPicture();
  rebuild();
});
function pictureValue(): string {
  if (picture) return picture;
  const u = f.picUrl.value.trim();
  return u && isPictureUrl(u) ? u : '';
}
function drawPicture(): void {
  clear(f.picThumb);
  const v = pictureValue();
  const u = f.picUrl.value.trim();
  if (picture) setState(f.picState, t('adv.pictureIn', { n: picture.length }), 'ok');
  else if (u) setState(f.picState, isPictureUrl(u) ? t('adv.pictureUrlOk') : t('adv.pictureUrlBad'), isPictureUrl(u) ? 'ok' : 'bad');
  else if (!f.picState.classList.contains('u-bad')) setState(f.picState, t('adv.pictureHelp'));
  if (v) {
    const img = el('img', { alt: '', width: 48, height: 48, referrerpolicy: 'no-referrer' });
    img.src = v;
    f.picThumb.append(img);
  }
  f.picRemove.hidden = !v;
}

/* ---------- goal ---------- */
function readGoal(): Goal | null {
  const g = f.goal.value.trim();
  const unit = f.goalUnit.value;
  if (!g) {
    setState(f.goalState, t('mk.goalHelp'));
    return { kind: 'none' };
  }
  if (isFiat(unit)) {
    const r = parseFiat(g);
    if (!r.ok) {
      setState(f.goalState, r.reason === 'large' ? t('mk.amountLarge') : t('mk.fiatFormat'), 'bad');
      return null;
    }
    const goal: Goal = { kind: 'fiat', currency: unit, minor: r.minor };
    let line = t('mk.goalFiat', { goal: formatFiat(r.minor, unit, true) });
    if (price && price.cur === unit) line += ` (≈ ${fiatGoalInDoge(r.minor, price.e8)} DOGE)`;
    setState(f.goalState, line, 'ok');
    if (!price || price.cur !== unit) void loadPrice(unit);
    return goal;
  }
  const r = parseDoge(g);
  if (!r.ok) {
    setState(f.goalState, t(amountKey(r.reason)), 'bad');
    return null;
  }
  setState(f.goalState, t('mk.goalOk', { goal: `${formatDoge(r.koinu)} DOGE` }), 'ok');
  return { kind: 'doge', koinu: r.koinu };
}
let priceAsked = '';
async function loadPrice(cur: string): Promise<void> {
  if (priceAsked === cur || !isFiat(cur)) return;
  priceAsked = cur;
  const q = await fetchQuote((u, i) => fetch(u, i), cur);
  if (q) {
    price = { cur, e8: BigInt(q.priceE8) };
    rebuild();
  }
}
const amountKey = (r: 'format' | 'small' | 'large'): StringKey => (r === 'small' ? 'mk.amountSmall' : r === 'large' ? 'mk.amountLarge' : 'mk.amountFormat');

function readAmounts(): bigint[] | null {
  const out: bigint[] = [];
  for (const inp of f.amounts) {
    const v = inp.value.trim();
    if (!v) continue;
    const r = parseDoge(v);
    if (!r.ok) {
      setState(f.amtState, t(amountKey(r.reason)), 'bad');
      return null;
    }
    out.push(r.koinu);
  }
  if (!out.length) {
    setState(f.amtState, t('adv.amountsNeeded'), 'bad');
    return null;
  }
  setState(f.amtState, t('adv.amountsHelp'));
  return out;
}

/* ---------- campaign start ---------- */
function todayIso(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function sinceValue(): number {
  if (f.sinceAll.checked) return 0;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(f.since.value);
  if (!m) return Math.floor(new Date(new Date().toDateString()).getTime() / 1000);
  const s = Math.floor(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime() / 1000);
  return Math.min(4_102_444_800, Math.max(1_356_998_400, s));
}
f.since.value = todayIso();
f.sinceAll.addEventListener('change', () => {
  f.since.disabled = f.sinceAll.checked;
  rebuild();
});

/* ---------- server ---------- */
function readServer(): string | null {
  const v = f.server.value.trim();
  if (!v) {
    setState(f.serverState, t('adv.serverHelp'));
    return '';
  }
  const c = validateServerUrl(v);
  if (!c.ok) {
    setState(f.serverState, c.reason, 'bad');
    return null;
  }
  setState(f.serverState, t('adv.serverOk'), 'ok');
  return c.url;
}

/* ---------- build the page from the form ---------- */
let previewTimer: ReturnType<typeof setTimeout> | undefined;
function rebuild(): void {
  const name = cleanField(f.name.value, LIMITS.name);
  const about = cleanField(f.about.value, LIMITS.about);
  f.aboutCount.textContent = `${[...f.about.value].length} / ${LIMITS.about}`;
  if (!name && f.name.value) setState(f.nameState, t('mk.nameNeeded'), 'bad');
  else setState(f.nameState, t('mk.nameHelp'));
  const goal = readGoal();
  const amounts = readAmounts();
  const server = readServer();
  const theme: Theme = f.themeDark.checked ? 'dark' : 'light';
  let page: DonatePage | null = null;
  if (name && address && goal && amounts && server !== null) {
    page = { address, name, about, goal, amounts, accent, thanks: cleanField(f.thanks.value, LIMITS.thanks), since: sinceValue(), picture: pictureValue(), theme, server };
  }
  let fragment = page ? encodePage(page) : '';
  if (page && fragment.length > MAX_FRAGMENT) {
    setState(f.picState, t('err.tooLong'), 'bad');
    page = null;
    fragment = '';
  }
  if (!page) {
    current = null;
    createBtn.disabled = true;
    result.hidden = true;
  } else {
    const url = pageUrl(fragment);
    const qrUrl = url.length > 900 ? pageUrl(encodePage(withoutPicture(page))) : url;
    current = { page, fragment, url, qrUrl };
    createBtn.disabled = false;
    if (shown) drawResult();
  }
  if (previewTimer) clearTimeout(previewTimer);
  previewTimer = setTimeout(drawPreview, 120);
}

function drawPreview(): void {
  if (!current) {
    clear(preview);
    previewEmpty.hidden = false;
    return;
  }
  previewEmpty.hidden = true;
  renderPage(preview, current.page, { preview: true, url: current.url });
}

/* ---------- result ---------- */
const outUrl = $<HTMLInputElement>('out-url');
const qrBox = $('qr');
const shareBtn = $<HTMLButtonElement>('share');
shareBtn.hidden = typeof navigator.share !== 'function';
const saveNote = $('keep-note');

function drawResult(): void {
  if (!current) return;
  const c = current;
  result.hidden = false;
  outUrl.value = c.url;
  setSvg(qrBox, qrSvg(c.qrUrl, t('res.qr')));
  $('qr-short').hidden = c.qrUrl === c.url;
  $<HTMLAnchorElement>('open-page').href = `../../d/#${c.fragment}`;
  const text = t('page.shareText', { name: c.page.name });
  $<HTMLAnchorElement>('send-email').href = `mailto:?subject=${encodeURIComponent(c.page.name)}&body=${encodeURIComponent(`${text}\n\n${c.url}`)}`;
  $<HTMLAnchorElement>('send-sms').href = `sms:?&body=${encodeURIComponent(`${text} ${c.url}`)}`;
  $<HTMLAnchorElement>('send-x').href = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(c.url)}`;
  $('embed-frame').textContent = frameSnippet(c);
  $('embed-button').textContent = buttonSnippet(c, t('res.buttonText'));
  drawOverlay();
}



/* ---------- overlay options ---------- */
const ov = {
  w: $<HTMLInputElement>('ov-w'),
  pos: $<HTMLSelectElement>('ov-pos'),
  theme: $<HTMLSelectElement>('ov-theme'),
  sound: $<HTMLInputElement>('ov-sound'),
  motion: $<HTMLInputElement>('ov-motion'),
  test: $<HTMLInputElement>('ov-test'),
  url: $<HTMLInputElement>('ov-url'),
  open: $<HTMLAnchorElement>('ov-open'),
};
ov.w.value = String(OVERLAY_DEFAULTS.width);
function overlayOptions(): OverlayOptions {
  const w = Number(ov.w.value);
  return {
    ...OVERLAY_DEFAULTS,
    width: Number.isInteger(w) && w >= 240 && w <= 1920 ? w : OVERLAY_DEFAULTS.width,
    pos: ov.pos.value === 'top' ? 'top' : 'bottom',
    theme: ov.theme.value === 'light' ? 'light' : ov.theme.value === 'clear' ? 'clear' : 'dark',
    sound: ov.sound.checked,
    reduced: ov.motion.checked,
    test: ov.test.checked,
  };
}
function drawOverlay(): void {
  if (!current) return;
  const u = overlayUrl(current.fragment, overlayOptions());
  ov.url.value = u;
  ov.open.href = '../../d/overlay/' + u.slice(u.indexOf('#'));
}
for (const n of [ov.w, ov.pos, ov.theme, ov.sound, ov.motion, ov.test]) n.addEventListener('input', drawOverlay);
for (const n of [ov.pos, ov.theme, ov.sound, ov.motion, ov.test]) n.addEventListener('change', drawOverlay);
$('ov-copy').addEventListener('click', (e) => void copyWithFlash(e.currentTarget as HTMLElement, ov.url.value));

/* ---------- saving in My pages ---------- */
function keep(): void {
  if (!current) return;
  const now = Date.now();
  const old = editingId ? store.get(editingId) : undefined;
  const id = old ? old.id : newId();
  const kept = store.put({ id, name: current.page.name, fragment: current.fragment, created: old?.created ?? now, updated: now });
  editingId = id;
  setEditing(true);
  saveNote.textContent = kept ? t('res.saved') : t('res.notSaved');
  renderMine();
}

createBtn.addEventListener('click', () => {
  if (!current) return;
  shown = true;
  keep();
  drawResult();
  result.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  outUrl.focus({ preventScroll: true });
});

$('copy').addEventListener('click', async (e) => {
  const ok = await copyWithFlash(e.currentTarget as HTMLElement, outUrl.value);
  $('copied').textContent = ok ? t('res.copied') : '';
  if (!ok) outUrl.select();
});
outUrl.addEventListener('focus', () => outUrl.select());
shareBtn.addEventListener('click', async () => {
  if (!current) return;
  try {
    await navigator.share({ title: current.page.name, text: t('page.shareText', { name: current.page.name }), url: current.url });
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'AbortError')) flashButton(shareBtn, t('page.couldNotShare'), false);
  }
});
$('qr-png').addEventListener('click', async (e) => {
  if (!current) return;
  const b = await qrPngBlob(current.qrUrl, 1024);
  if (b) downloadBlob('donate-qr.png', b);
  flashButton(e.currentTarget as HTMLElement, b ? t('res.qrPng') + ' ✓' : t('page.couldNotShare'), !!b);
});
for (const id of ['copy-frame', 'copy-button']) {
  $(id).addEventListener('click', (e) => void copyWithFlash(e.currentTarget as HTMLElement, $(id === 'copy-frame' ? 'embed-frame' : 'embed-button').textContent ?? ''));
}

/* ---------- poster ---------- */
const paper = $<HTMLSelectElement>('paper');
if (/-(US|CA|MX|PH)$/i.test(navigator.language || '')) paper.value = 'letter';
$('print').addEventListener('click', () => {
  if (!current) return;
  const p = current.page;
  const size = ['a4', 'letter', 'card'].includes(paper.value) ? paper.value : 'a4';
  document.querySelector('.ap-sheet')?.remove();
  const qr = el('div', { class: 'ap-sheet-qr' });
  setSvg(qr, qrSvg(current.qrUrl, t('res.qr')));
  const pic = p.picture.startsWith('data:') ? el('img', { class: 'dn-sheet-pic', alt: '', width: 96, height: 96 }) : null;
  if (pic) pic.src = p.picture;
  const sheet = el('div', { class: `ap-sheet sz-${size} dn-sheet`, 'aria-hidden': 'true' },
    el('p', { class: 'ap-sheet-kicker' }, t('sheet.kicker')),
    pic,
    el('h2', {}, p.name),
    p.about && size !== 'card' ? el('p', { class: 'ap-sheet-line' }, p.about) : null,
    p.goal.kind !== 'none' ? el('p', { class: 'ap-sheet-note' }, t('page.goalOnly', { goal: goalLabel(p.goal) })) : null,
    qr,
    el('p', { class: 'ap-sheet-how' }, t('sheet.how')),
    el('p', { class: 'ap-sheet-mono' }, p.address),
    el('p', { class: 'ap-sheet-foot' }, t('sheet.foot', { name: p.name })),
  );
  document.body.append(sheet);
  document.body.classList.add('ap-printing');
  const done = (): void => {
    document.body.classList.remove('ap-printing');
    sheet.remove();
    window.removeEventListener('afterprint', done);
  };
  window.addEventListener('afterprint', done);
  window.print();
});

/* ---------- My pages ---------- */
const mineDlg = wireDialog($<HTMLDialogElement>('mine-modal'), [$('mine-open')]);
const advDlg = wireDialog($<HTMLDialogElement>('adv-modal'), [$('adv-open')]);
void advDlg;
const mineList = $('mine-list');
const mineUndo = $('mine-undo');
let undoTimer: ReturnType<typeof setTimeout> | undefined;

function when(ms: number): string {
  const d = new Date(ms);
  const day = (x: Date): number => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 86_400_000);
  if (diff === 0) return t('mine.today', { time: clockOf(ms) });
  if (diff === 1) return t('mine.yesterday', { time: clockOf(ms) });
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function renderMine(): void {
  const items = store.list();
  clear(mineList);
  $('mine-empty').hidden = items.length > 0;
  $('mine-warn').hidden = store.ok;
  $<HTMLButtonElement>('mine-export').disabled = items.length === 0;
  for (const it of items) {
    const r = decodePage(it.fragment);
    const name = it.name || (r.ok ? r.page.name : '');
    const meta = r.ok ? (r.page.goal.kind === 'none' ? t('mine.noGoal') : t('mine.goal', { goal: goalLabel(r.page.goal) })) : t('mine.damaged');
    const url = pageUrl(it.fragment);
    const btn = (label: StringKey, aria: StringKey, fn: (b: HTMLElement) => void, cls = 'u-btn alt sm'): HTMLButtonElement => {
      const b = el('button', { type: 'button', class: cls, 'aria-label': t(aria, { name }) }, t(label));
      b.addEventListener('click', () => fn(b));
      return b;
    };
    mineList.append(
      el('li', { class: 'dn-mine-item' },
        el('div', { class: 'dn-mine-t' }, el('strong', {}, name), el('span', { class: 'u-help' }, `${meta} · ${when(it.updated)}`)),
        el('div', { class: 'dn-mine-acts' },
          btn('mine.copy', 'mine.copyLabel', (b) => void copyWithFlash(b, url)),
          r.ok ? btn('mine.edit', 'mine.editLabel', () => edit(it)) : null,
          el('a', { class: 'u-btn alt sm', href: `../../d/#${it.fragment}`, target: '_blank', rel: 'noopener', 'aria-label': t('mine.openLabel', { name }) }, t('mine.openPage')),
          btn('mine.dup', 'mine.dupLabel', () => {
            store.duplicate(it.id, (n) => t('mine.copyOf', { name: n }));
            renderMine();
          }),
          btn('mine.del', 'mine.delLabel', () => del(it), 'u-btn alt sm dn-del'),
        ),
      ),
    );
  }
}

function del(it: SavedPage): void {
  const r = store.remove(it.id);
  if (!r) return;
  if (editingId === it.id) {
    editingId = '';
    setEditing(false);
  }
  renderMine();
  clear(mineUndo);
  const u = el('button', { type: 'button', class: 'ap-textbtn', id: 'mine-undo-btn' }, t('mine.undo'));
  u.addEventListener('click', () => {
    store.restore(r);
    clear(mineUndo);
    renderMine();
  });
  mineUndo.append(t('mine.deleted', { name: it.name }), ' ', u);
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = setTimeout(() => clear(mineUndo), 12_000);
  u.focus();
}

function edit(it: SavedPage): void {
  const r = decodePage(it.fragment);
  if (!r.ok) return;
  const p = r.page;
  f.name.value = p.name;
  f.addr.value = p.address;
  f.about.value = p.about;
  if (p.goal.kind === 'none') {
    f.goal.value = '';
    f.goalUnit.value = 'DOGE';
  } else if (p.goal.kind === 'doge') {
    f.goal.value = formatDoge(p.goal.koinu).replace(/,/g, '');
    f.goalUnit.value = 'DOGE';
  } else {
    f.goal.value = formatFiat(p.goal.minor, p.goal.currency).replace(/[^0-9.]/g, '').replace(/\.00$/, '');
    f.goalUnit.value = p.goal.currency;
  }
  f.amounts.forEach((inp, i) => (inp.value = p.amounts[i] !== undefined ? formatDoge(p.amounts[i] as bigint).replace(/,/g, '') : ''));
  f.thanks.value = p.thanks;
  f.sinceAll.checked = p.since === 0;
  f.since.disabled = p.since === 0;
  if (p.since) f.since.value = todayIso(new Date(p.since * 1000));
  f.themeDark.checked = p.theme === 'dark';
  f.themeLight.checked = p.theme !== 'dark';
  f.server.value = p.server;
  picture = p.picture.startsWith('data:') ? p.picture : '';
  f.picUrl.value = p.picture.startsWith('https:') ? p.picture : '';
  editingId = it.id;
  setEditing(true, p.name);
  mineDlg.close();
  pickAccent(p.accent, false);
  checkAddress();
  drawPicture();
  shown = true;
  rebuild();
  drawResult();
  // Simple mode (/forms.js) starts again at question one with these answers
  document.dispatchEvent(new Event('fx:filled'));
  f.name.focus();
}

function setEditing(on: boolean, name = ''): void {
  createBtn.textContent = on ? t('mk.save') : t('mk.create');
  editNote.hidden = !on || !name;
  if (on && name) {
    clear(editNote);
    const stop = el('button', { type: 'button', class: 'ap-textbtn', id: 'edit-stop' }, t('mk.stopEdit'));
    stop.addEventListener('click', resetForm);
    editNote.append(t('mk.editing', { name }), ' ', stop);
  }
}

function resetForm(): void {
  editingId = '';
  shown = false;
  for (const n of [f.name, f.addr, f.goal, f.thanks, f.server, f.picUrl]) n.value = '';
  f.about.value = '';
  f.goalUnit.value = 'DOGE';
  DEFAULT_AMOUNTS.forEach((k, i) => ((f.amounts[i] as HTMLInputElement).value = formatDoge(k).replace(/,/g, '')));
  picture = '';
  f.sinceAll.checked = false;
  f.since.disabled = false;
  f.since.value = todayIso();
  f.themeLight.checked = true;
  setEditing(false);
  pickAccent(DEFAULT_ACCENT, false);
  checkAddress();
  drawPicture();
  result.hidden = true;
  f.name.focus();
}

$('mine-export').addEventListener('click', () => downloadText('donation-pages.json', store.exportJson(SITE), 'application/json'));
const importFile = $<HTMLInputElement>('mine-import-file');
$('mine-import').addEventListener('click', () => importFile.click());
importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  importFile.value = '';
  if (!file) return;
  const text = file.size > 2_000_000 ? '' : await file.text();
  const n = store.importJson(text);
  clear(mineUndo);
  mineUndo.append(n === null ? t('mine.importBad') : n === 0 ? t('mine.importNone') : t('mine.imported', { n }));
  renderMine();
});

/* ---------- scanning an address QR code with the camera (the browser's own decoder only) ---------- */
type Detector = { detect(src: CanvasImageSource): Promise<Array<{ rawValue: string }>> };
type DetectorCtor = new (o: { formats: string[] }) => Detector;
const BD = (globalThis as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
const scanBtn = $<HTMLButtonElement>('scan');
scanBtn.hidden = !BD || !navigator.mediaDevices?.getUserMedia;
const scanDlg = $<HTMLDialogElement>('scan-modal');
const scanDialog = wireDialog(scanDlg, []);
let scanStop: (() => void) | null = null;
scanBtn.addEventListener('click', async () => {
  if (!BD) return;
  const video = $<HTMLVideoElement>('scan-video');
  const msg = $('scan-msg');
  msg.textContent = '';
  scanDialog.open(scanBtn);
  let stream: MediaStream | null = null;
  let alive = true;
  scanStop = () => {
    alive = false;
    stream?.getTracks().forEach((tr) => tr.stop());
    video.srcObject = null;
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = stream;
    await video.play();
    const det = new BD({ formats: ['qr_code'] });
    while (alive) {
      const codes = await det.detect(video).catch(() => []);
      const raw = codes[0]?.rawValue;
      if (raw) {
        const a = raw.replace(/^dogecoin:/i, '').split('?')[0]?.trim() ?? '';
        if (addressNetwork(a) === 'mainnet') {
          f.addr.value = a;
          scanDialog.close();
          checkAddress();
          return;
        }
        msg.textContent = t('mk.scanNotAddress');
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  } catch {
    msg.textContent = t('mk.scanNoCamera');
  }
});
scanDlg.addEventListener('close', () => scanStop?.());

/* ---------- wiring ---------- */
for (const n of [f.name, f.about, f.goal, f.thanks, f.server, f.since, ...f.amounts]) n.addEventListener('input', rebuild);
for (const n of [f.goalUnit, f.themeLight, f.themeDark, f.since]) n.addEventListener('change', rebuild);
DEFAULT_AMOUNTS.forEach((k, i) => ((f.amounts[i] as HTMLInputElement).value = formatDoge(k).replace(/,/g, '')));
pickAccent(DEFAULT_ACCENT, false);
drawPicture();
renderMine();
checkAddress();
void MAX_PICTURE_DATA;
void FIAT_CURRENCIES;
