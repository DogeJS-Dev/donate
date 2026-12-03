/**
 * Draws a donation page into a host element. Used by the hosted page (/d/) and by the maker's live preview.
 * Everything from the link is added as text nodes or checked attribute values, never as markup.
 */
import { clear, copyWithFlash, el, flashButton, setSvg } from '../shared/dom.js';
import { qrSvg } from '../shared/qr.js';
import { trustBadge } from '../shared/verified-ui.js';
import { pictureKind, type DonatePage } from './codec.js';
import { summarize, type Donation } from './donations.js';
import { formatDoge, parseDoge } from './money.js';
import type { ReadState } from './reader.js';
import { t } from './strings.js';
import { explorerTx, paymentUri } from './uri.js';
import { ago, clockOf, dogeText, goalLabel, goalView, initialOf, onAccent } from './view.js';

export interface PageOptions {
  /** The maker's preview: no network, no live line. */
  preview?: boolean;
  /** The page's own link (Share / Copy page link). */
  url: string;
  /** "Open in wallet" or "Copy address" was used: read sooner for a while. */
  onIntent?: () => void;
  /** Live totals switch (visitor's choice about the free service); absent = no switch. */
  free?: { on: boolean; toggle(on: boolean): void };
  /** Totals come from the owner's own server. */
  ownServer?: boolean;
  now?: () => number;
}

export interface PageView {
  root: HTMLElement;
  setState(s: ReadState, priceE8: bigint | null): void;
  thank(d: Donation): void;
  /** Re-draw relative times (called every minute). */
  tick(): void;
}

const svgNS = 'http://www.w3.org/2000/svg';
function icon(d: string): SVGSVGElement {
  const s = document.createElementNS(svgNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'dn-ico');
  s.setAttribute('focusable', 'false');
  const p = document.createElementNS(svgNS, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
const I_WALLET = 'M5 7V6a2 2 0 0 1 2-2h11v3M3 7h18v13H3zM16 13.5h2';
const I_COPY = 'M9 9h11v11H9zM5 15H4V4h11v1';
const I_SHARE = 'M6 12a2.5 2.5 0 1 0 0 .01M18 6a2.5 2.5 0 1 0 0 .01M18 18a2.5 2.5 0 1 0 0 .01M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6';
const I_EXT = 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6';

export function renderPage(host: HTMLElement, page: DonatePage, o: PageOptions): PageView {
  const now = o.now ?? Date.now;
  clear(host);
  let state: ReadState = { status: o.preview ? 'off' : 'loading', snapshot: null };
  let price: bigint | null = null;
  let koinu: bigint | null = page.amounts[Math.min(1, page.amounts.length - 1)] ?? null;
  let custom = false;

  /* ---- cause ---- */
  const kind = pictureKind(page.picture);
  const pic =
    kind === 'data' || kind === 'url'
      ? el('img', { class: 'dn-pic', alt: t('page.picture', { name: page.name }), width: 96, height: 96, decoding: 'async', referrerpolicy: 'no-referrer' })
      : el('span', { class: 'dn-pic dn-initial', 'aria-hidden': 'true' }, initialOf(page.name));
  if (pic instanceof HTMLImageElement) {
    pic.src = page.picture; // a checked data: picture or https:// address, set as a property
    pic.addEventListener('error', () => pic.replaceWith(el('span', { class: 'dn-pic dn-initial', 'aria-hidden': 'true' }, initialOf(page.name))), { once: true });
  }
  const head = el('header', { class: 'dn-head' }, pic, el('div', { class: 'dn-head-t' }, el('h1', { class: 'dn-name' }, page.name), page.about ? el('p', { class: 'dn-about' }, page.about) : null,
    // a green Verified badge when the address is on the public list, else "Why not verified?" (not in the maker's preview)
    o.preview ? null : el('p', { class: 'dn-trust ap-trust-line' }, trustBadge(page.address, true, { act: 'donation', howUrl: '../verified/', listUrl: '../verified/list.json' }))));

  /* ---- goal ---- */
  const big = el('p', { class: 'dn-big' });
  const sub = el('span', { class: 'dn-sub' });
  const fill = el('span', { class: 'dn-fill' });
  const bar = el('div', { class: 'dn-bar', role: 'progressbar', 'aria-label': t('page.raised', { amount: '' }).trim(), 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
  const meta = el('p', { class: 'dn-meta' });
  const note = el('p', { class: 'dn-note' });
  const live = el('p', { class: 'dn-live', role: 'status', 'aria-live': 'polite' });
  const goalBox = el('section', { class: 'dn-goal', 'aria-label': t('page.raised', { amount: '' }).trim() }, el('div', { class: 'dn-figs' }, big, sub), bar, meta, note, live);

  /* ---- give ---- */
  const chips = el('div', { class: 'dn-chips', role: 'radiogroup', 'aria-label': t('page.amounts') });
  const chipBtns = page.amounts.map((k) => {
    const b = el('button', { type: 'button', role: 'radio', class: 'dn-chip', 'aria-checked': 'false' }, formatDoge(k), el('small', {}, ' DOGE'));
    b.addEventListener('click', () => {
      custom = false;
      other.value = '';
      otherState.textContent = '';
      koinu = k;
      sync();
    });
    return b;
  });
  const otherBtn = el('button', { type: 'button', role: 'radio', class: 'dn-chip dn-chip-other', 'aria-checked': 'false' }, t('page.other'));
  chips.append(...chipBtns, otherBtn);
  const radios = [...chipBtns, otherBtn];
  chips.addEventListener('keydown', (e) => {
    const d = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
    if (!d) return;
    e.preventDefault();
    const cur = Math.max(0, radios.findIndex((b) => b.getAttribute('aria-checked') === 'true'));
    const next = radios[(cur + d + radios.length) % radios.length] as HTMLButtonElement;
    next.focus();
    next.click();
  });
  const otherId = 'dn-other-' + Math.random().toString(36).slice(2, 8);
  const other = el('input', { type: 'text', id: otherId, class: 'dn-other-in', inputmode: 'decimal', autocomplete: 'off', placeholder: t('page.otherPh'), 'aria-describedby': otherId + '-s' });
  const otherState = el('p', { class: 'dn-other-s', id: otherId + '-s', 'aria-live': 'polite' });
  const otherBox = el('div', { class: 'dn-other', hidden: true }, el('label', { class: 'ap-sr', for: otherId }, t('page.otherLabel')), other, otherState);
  otherBtn.addEventListener('click', () => {
    custom = true;
    otherBox.hidden = false;
    readOther();
    sync();
    if (!o.preview) other.focus();
  });
  const readOther = (): void => {
    const v = other.value.trim();
    if (!v) {
      koinu = null;
      otherState.textContent = '';
      return;
    }
    const r = parseDoge(v);
    koinu = r.ok ? r.koinu : null;
    otherState.textContent = r.ok ? '' : t('page.amountBad');
  };
  other.addEventListener('input', () => {
    readOther();
    sync();
  });

  const qr = el('div', { class: 'dn-qr' });
  const walletBtn = el('a', { class: 'u-btn dn-wallet' }, icon(I_WALLET), el('span', {}, t('page.openWallet')));
  walletBtn.addEventListener('click', () => o.onIntent?.());
  const addr = el('p', { class: 'dn-addr', translate: 'no' }, page.address);
  const copyBtn = el('button', { type: 'button', class: 'u-btn alt sm dn-copy' }, icon(I_COPY), el('span', {}, t('page.copyAddress')));
  copyBtn.addEventListener('click', async () => {
    const span = copyBtn.querySelector('span') as HTMLElement;
    await copyWithFlash(span, page.address);
    o.onIntent?.();
  });
  const waiting = el('p', { class: 'dn-waiting', hidden: true }, t('page.waiting'));
  const give = el(
    'section',
    { class: 'dn-give', 'aria-labelledby': 'dn-give-h' },
    el('h2', { class: 'dn-h2', id: 'dn-give-h' }, t('page.chooseAmount')),
    chips,
    otherBox,
    el('div', { class: 'dn-pay' }, qr, el('div', { class: 'dn-pay-t' }, walletBtn, el('p', { class: 'dn-scan' }, t('page.scan')))),
    el('div', { class: 'dn-addrbox' }, el('p', { class: 'dn-addr-l' }, t('page.addressLabel')), addr, el('p', { class: 'dn-check' }, t('page.check', { name: page.name })), copyBtn),
    waiting,
  );

  /* ---- thank you ---- */
  const thanksAmount = el('p', { class: 'dn-thanks-a' });
  const shareBtn = shareButton(page, o.url);
  const thanks = el('section', { class: 'dn-thanks', hidden: true, role: 'status', 'aria-live': 'polite', tabindex: '-1' },
    el('img', { class: 'dn-thanks-img', src: imgRoot() + 'images/dog-cheer.webp', alt: '', width: 120, height: 101, decoding: 'async' }),
    el('div', {}, el('h2', { class: 'dn-thanks-h' }, t('page.thanksTitle')), thanksAmount, el('p', { class: 'dn-thanks-m' }, page.thanks || t('page.thanksDefault')), el('p', { class: 'dn-thanks-s' }, t('page.thanksShare')), shareButton(page, o.url)),
  );

  /* ---- recent ---- */
  const list = el('ul', { class: 'dn-list' });
  const recent = el('section', { class: 'dn-recent', 'aria-labelledby': 'dn-recent-h', hidden: true }, el('h2', { class: 'dn-h2', id: 'dn-recent-h' }, t('page.recent')), list);

  /* ---- small print ---- */
  const small = el('div', { class: 'dn-small' });

  const root = el(
    'article',
    { class: 'dn-page', 'data-theme': page.theme },
    el('div', { class: 'dn-main' }, head, goalBox, thanks, recent),
    el('div', { class: 'dn-side' }, give, el('div', { class: 'dn-sharerow' }, shareBtn), small),
  );
  root.style.setProperty('--dn-accent', page.accent);
  root.style.setProperty('--dn-on', onAccent(page.accent));
  host.append(root);

  function sync(): void {
    radios.forEach((b, i) => {
      const on = i === chipBtns.length ? custom : !custom && koinu === page.amounts[i];
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (!radios.some((b) => b.tabIndex === 0)) (radios[0] as HTMLElement).tabIndex = 0;
    otherBox.hidden = !custom;
    const uri = paymentUri(page.address, koinu, page.name);
    walletBtn.href = uri;
    (walletBtn.lastChild as HTMLElement).textContent = koinu ? t('page.openWalletAmount', { amount: formatDoge(koinu) }) : t('page.openWallet');
    setSvg(qr, qrSvg(uri, koinu ? t('page.qrLabel', { amount: dogeText(koinu), name: page.name }) : t('page.qrLabelAny', { name: page.name })));
  }

  function draw(): void {
    const s = state.snapshot;
    const showLive = !o.preview;
    if (!s) {
      // Nothing known: never a zero. The goal (if any) is shown on its own.
      big.textContent = '';
      const g = page.goal;
      sub.textContent = g.kind === 'none' ? '' : t('page.goalOnly', { goal: goalLabel(g) });
      bar.hidden = true;
      meta.textContent = '';
      note.textContent = '';
      goalBox.classList.toggle('is-empty', true);
      goalBox.hidden = g.kind === 'none' && !showLive;
      recent.hidden = true;
    } else {
      const sum = summarize(s);
      const v = goalView(page.goal, sum, price);
      goalBox.classList.toggle('is-empty', false);
      goalBox.hidden = false;
      big.textContent = v.big;
      sub.textContent = v.sub;
      bar.hidden = v.permille === null;
      if (v.permille !== null) {
        fill.style.width = (v.permille / 10).toFixed(1) + '%';
        bar.setAttribute('aria-valuenow', String(v.percent ?? 0));
        bar.setAttribute('aria-valuetext', `${v.percent ?? 0}%`);
      }
      meta.textContent = t('page.count', { n: sum.count }) + (state.status === 'ok' ? ' · ' + t('page.updated', { time: clockOf(s.at) }) : '');
      note.textContent = v.note;
      clear(list);
      for (const d of sum.recent) {
        const amount = dogeText(d.koinu);
        list.append(el('li', {}, el('strong', {}, amount), el('span', { class: 'dn-when' }, ago(d.time, now())), el('a', { class: 'dn-view', href: explorerTx(d.txid), target: '_blank', rel: 'noopener noreferrer', 'aria-label': t('page.recentViewLabel', { amount }) }, t('page.recentView'), icon(I_EXT))));
      }
      if (!sum.recent.length) list.append(el('li', { class: 'dn-none' }, t('page.recentEmpty')));
      recent.hidden = false;
    }
    // the one live line
    const time = s ? clockOf(s.at) : '';
    const resume = state.retryAt ? clockOf(state.retryAt) : '';
    let line = '';
    if (showLive) {
      if (state.status === 'loading') line = t('page.reading');
      else if (state.status === 'failed') line = s ? t('page.couldNot', { time }) : t('page.couldNotNone');
      else if (state.status === 'paused') line = s ? t('page.paused', { time, resume }) : t('page.pausedNone', { resume });
      else if (state.status === 'offline') line = s ? t('page.offline', { time }) : t('page.offlineNone');
      else if (state.status === 'off') line = t('page.off');
    }
    live.textContent = line;
    live.hidden = !line;
    live.classList.toggle('is-warn', state.status === 'failed' || state.status === 'paused' || state.status === 'offline');
    drawSmall();
  }

  function drawSmall(): void {
    clear(small);
    if (o.preview) return;
    if (o.ownServer) {
      small.append(el('p', {}, t('page.sourceOwn')));
      return;
    }
    if (!o.free) return;
    if (o.free.on) small.append(el('p', {}, t('page.source'), ' ', el('button', { type: 'button', class: 'ap-textbtn dn-textbtn dn-free-off', onclick: () => o.free?.toggle(false) }, t('page.turnOff'))));
    else small.append(el('p', {}, t('page.off'), ' ', el('button', { type: 'button', class: 'ap-textbtn dn-textbtn dn-free-on', onclick: () => o.free?.toggle(true) }, t('page.turnOn'))));
  }

  sync();
  draw();
  return {
    root,
    setState(s, p) {
      state = s;
      price = p;
      draw();
    },
    thank(d) {
      thanksAmount.textContent = t('page.thanksArrived', { amount: dogeText(d.koinu) });
      thanks.hidden = false;
      root.classList.add('is-thanked');
      waiting.hidden = true;
      thanks.classList.remove('is-in');
      void thanks.offsetWidth;
      thanks.classList.add('is-in');
      const r = thanks.getBoundingClientRect();
      if (!o.preview && (r.top < 0 || r.bottom > window.innerHeight)) thanks.scrollIntoView({ block: 'nearest', behavior: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    },
    tick() {
      draw();
    },
  };
}

/** Where the site root is, from this page ("../" on /d/, "../../" on /donate/app/). */
function imgRoot(): string {
  const p = typeof location !== 'undefined' ? location.pathname : '/';
  const depth = p.replace(/[^/]*$/, '').split('/').filter(Boolean).length;
  return depth ? '../'.repeat(depth) : './';
}

export function shareButton(page: DonatePage, url: string): HTMLButtonElement {
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const label = el('span', {}, canShare ? t('page.share') : t('page.copyLink'));
  const b = el('button', { type: 'button', class: 'u-btn alt sm dn-share' }, icon(I_SHARE), label);
  b.addEventListener('click', async () => {
    if (canShare) {
      try {
        await navigator.share({ title: page.name, text: t('page.shareText', { name: page.name }), url });
      } catch (e) {
        if (!(e instanceof DOMException && e.name === 'AbortError')) flashButton(label, t('page.couldNotShare'), false);
      }
    } else await copyWithFlash(label, url);
  });
  return b;
}

/** Shows or hides the "waiting for your donation" line inside a rendered page. */
export function setWaiting(view: PageView, on: boolean): void {
  const w = view.root.querySelector<HTMLElement>('.dn-waiting');
  if (w) w.hidden = !on;
}
