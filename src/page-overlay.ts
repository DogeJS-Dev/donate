// /d/overlay/ : a transparent page for an OBS or Streamlabs "Browser source": a compact goal bar and an
// animated Doge alert for each new donation. Options come after the page in the link (&w=480&theme=dark ...).
import { assertNetwork, EsploraLiteBackend } from '@dogejs/backends/lite';
import { byId, clear, el } from '../shared/dom.js';
import { makePublicService, rateLimited } from '../shared/public-service.js';
import { fetchQuote } from '../shared/rate.js';
import { browserStorage } from '../shared/storage.js';
import { decodePage, parseOverlayOptions, splitHash, type DonatePage, type OverlayOptions } from './codec.js';
import { summarize, type Donation } from './donations.js';
import { formatDoge } from './money.js';
import { OVERLAY_PLAN, OWN_OVERLAY_PLAN } from './plan.js';
import { DonationReader, type ChainSource, type ReadState } from './reader.js';
import { chime, unlockAudio } from './sound.js';
import { t } from './strings.js';
import { goalView, initialOf, onAccent } from './view.js';

const host = byId('ov');
const storage = browserStorage('dogejs.donate.probe');
const ALERT_MS = 7000;

function ownSource(url: string): ChainSource {
  const b = new EsploraLiteBackend({ baseUrl: url, timeoutMs: 8000 });
  let checked: Promise<void> | null = null;
  return {
    async getAddressTransactions(address, opts) {
      checked ??= assertNetwork(b as never, 'mainnet').catch((e: unknown) => {
        checked = null;
        throw e;
      });
      await checked;
      return b.getAddressTransactions(address, opts);
    },
  };
}

function start(page: DonatePage, o: OverlayOptions): void {
  const reduced = o.reduced || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const docEl = document.documentElement;
  docEl.style.setProperty('--ov-w', o.width + 'px');
  docEl.style.setProperty('--dn-accent', page.accent);
  docEl.style.setProperty('--dn-on', onAccent(page.accent));
  docEl.dataset['pos'] = o.pos;
  docEl.dataset['theme'] = o.theme;
  if (reduced) docEl.dataset['motion'] = 'reduced';
  document.title = `${page.name} · ${t('ov.title')}`;

  const name = el('span', { class: 'ov-name' }, page.name);
  const figs = el('span', { class: 'ov-figs' });
  const fill = el('span', { class: 'ov-fill' });
  const bar = el('div', { class: 'ov-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, fill);
  const stateLine = el('span', { class: 'ov-state' });
  const goalBox = el('div', { class: 'ov-goal', hidden: true }, el('div', { class: 'ov-row' }, el('span', { class: 'ov-badge', 'aria-hidden': 'true' }, initialOf(page.name)), name, figs), bar, stateLine);
  const stage = el('div', { class: 'ov-stage', 'aria-live': 'polite' });
  const wrap = el('div', { class: 'ov-wrap' }, stage, o.bar ? goalBox : null);
  clear(host);
  host.append(wrap);

  let price: bigint | null = null;
  let last: ReadState = { status: 'loading', snapshot: null };
  function draw(s: ReadState): void {
    last = s;
    if (!s.snapshot) {
      goalBox.hidden = page.goal.kind === 'none';
      figs.textContent = '';
      bar.hidden = true;
    } else {
      const v = goalView(page.goal, summarize(s.snapshot), price);
      goalBox.hidden = false;
      figs.textContent = v.compact;
      bar.hidden = v.permille === null;
      if (v.permille !== null) {
        fill.style.width = (v.permille / 10).toFixed(1) + '%';
        bar.setAttribute('aria-valuenow', String(v.percent ?? 0));
      }
    }
    stateLine.textContent = s.status === 'failed' ? t('ov.failed') : s.status === 'paused' ? t('ov.paused') : s.status === 'offline' ? t('ov.offline') : '';
    stateLine.hidden = !stateLine.textContent;
  }
  draw(last);

  /* ---- alerts, one after another ---- */
  const queue: bigint[] = [];
  let showing = false;
  function alert(koinu: bigint): void {
    queue.push(koinu);
    if (!showing) next();
  }
  function next(): void {
    const k = queue.shift();
    if (k === undefined) {
      showing = false;
      return;
    }
    showing = true;
    const coins = el('div', { class: 'ov-coins', 'aria-hidden': 'true' });
    if (!reduced) for (let i = 0; i < 12; i++) {
      const c = el('img', { class: 'ov-coin', src: '../../images/coin.svg', alt: '', width: 28, height: 28 });
      c.style.setProperty('--i', String(i));
      c.style.setProperty('--x', String(((i * 37) % 100) - 50));
      coins.append(c);
    }
    const card = el('div', { class: 'ov-alert', role: 'status' },
      coins,
      el('img', { class: 'ov-doge', src: '../../images/doge.webp', alt: '', width: 112, height: 137 }),
      el('div', { class: 'ov-alert-t' }, el('p', { class: 'ov-amt' }, '+' + t('ov.alert', { amount: formatDoge(k) })), el('p', { class: 'ov-line' }, page.thanks || t('ov.alertLine'))),
    );
    stage.append(card);
    if (o.sound) chime();
    setTimeout(() => card.classList.add('is-out'), ALERT_MS - (reduced ? 300 : 700));
    setTimeout(() => {
      card.remove();
      next();
    }, ALERT_MS);
  }

  if (o.test) {
    const testBtn = el('button', { type: 'button', class: 'ov-test' }, t('ov.test'));
    testBtn.addEventListener('click', () => {
      unlockAudio();
      const pick = page.amounts[Math.floor(Math.random() * page.amounts.length)] ?? 1_000_000_000n;
      alert(pick);
    });
    host.append(el('div', { class: 'ov-testbox' }, testBtn, el('p', {}, t('ov.testHint'))));
  }

  const own = !!page.server;
  const reader = new DonationReader({
    address: page.address,
    since: page.since,
    plan: own ? OWN_OVERLAY_PLAN : OVERLAY_PLAN,
    source: own ? ownSource(page.server) : (makePublicService(storage) as unknown as ChainSource),
    limit: own ? 200 : 50,
    firstLimit: own ? 200 : 100,
    storage,
    logKey: own ? 'dogejs.donate.reads.own-overlay' : 'dogejs.donate.reads.overlay',
    canRead: () => (navigator.onLine === false ? 'offline' : 'yes'),
    pausedUntil: (e) => {
      const r = rateLimited(e);
      return r ? (r.retryAt ?? Date.now() + 60_000) : undefined;
    },
    onState: (s, fresh: Donation[]) => {
      draw(s);
      // oldest first, so a burst of donations is thanked in the order they came
      for (const d of [...fresh].reverse()) if (d.koinu >= o.min) alert(d.koinu);
    },
  });
  reader.start();
  window.addEventListener('online', () => reader.wake());
  window.addEventListener('offline', () => reader.wake());
  const goal = page.goal;
  if (goal.kind === 'fiat') {
    const getPrice = async (): Promise<void> => {
      if (navigator.onLine === false) return;
      const q = await fetchQuote((u, i) => fetch(u, i), goal.currency);
      if (q) {
        price = BigInt(q.priceE8);
        draw(last);
      }
    };
    void getPrice();
    setInterval(() => void getPrice(), 10 * 60_000);
  }
}

function boot(): void {
  const { page: frag, opts } = splitHash(location.hash);
  const r = frag ? decodePage(frag) : null;
  if (!r || !r.ok) {
    host.append(el('p', { class: 'ov-invalid', role: 'alert' }, t('ov.invalid')));
    return;
  }
  start(r.page, parseOverlayOptions(opts));
}
window.addEventListener('hashchange', () => location.reload());
boot();
