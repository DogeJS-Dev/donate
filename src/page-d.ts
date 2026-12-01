// /d/ : the hosted donation page. The whole page comes from the link fragment and is shown as text only.
import { assertNetwork, EsploraLiteBackend } from '@dogejs/backends/lite';
import { byId, clear, el } from '../shared/dom.js';
import { makePublicService, rateLimited } from '../shared/public-service.js';
import { fetchQuote } from '../shared/rate.js';
import { browserStorage } from '../shared/storage.js';
import { decodePage, splitHash, type DonatePage } from './codec.js';
import { OWN_PAGE_PLAN, PAGE_PLAN } from './plan.js';
import { DonationReader, type ChainSource } from './reader.js';
import { renderPage, setWaiting } from './render.js';
import { t } from './strings.js';
import { freeAllowed, setFreeAllowed } from './prefs.js';
import { applyStrings } from './i18n-dom.js';

const host = byId('dn-view');
const storage = browserStorage('dogejs.donate.probe');

function invalid(empty: boolean): void {
  clear(host);
  host.append(
    el('div', { class: 'u-card dn-invalid', role: 'alert' },
      el('h1', {}, empty ? t('page.emptyTitle') : t('page.invalidTitle')),
      el('p', { class: 'u-lead' }, empty ? t('page.emptyText') : t('page.invalidText')),
      el('p', { class: 'u-row' }, el('a', { class: 'u-btn alt', href: '../donate/app/' }, t('page.makeOwn'))),
    ),
  );
}

/** The owner's own server, checked once to be on the main network. */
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

function start(page: DonatePage, url: string): void {
  const own = !!page.server;
  let reader: DonationReader | null = null;
  let price: bigint | null = null;
  const free = { on: freeAllowed(), toggle: (on: boolean) => toggleFree(on) };
  const view = renderPage(host, page, {
    url,
    ownServer: own,
    onIntent: () => {
      if (!reader) return;
      reader.eager();
      setWaiting(view, true);
    },
    ...(own ? {} : { free }),
  });
  document.title = `${page.name} | DogeJS`;

  const canRead = (): 'yes' | 'hidden' | 'offline' => (typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : document.visibilityState === 'hidden' ? 'hidden' : 'yes');

  function connect(): void {
    reader?.stop();
    reader = null;
    if (!own && !freeAllowed()) {
      view.setState({ status: 'off', snapshot: null }, price);
      return;
    }
    const source: ChainSource = own ? ownSource(page.server) : (makePublicService(storage) as unknown as ChainSource);
    reader = new DonationReader({
      address: page.address,
      since: page.since,
      plan: own ? OWN_PAGE_PLAN : PAGE_PLAN,
      source,
      limit: own ? 200 : 50,
      firstLimit: own ? 200 : 100,
      storage,
      logKey: own ? 'dogejs.donate.reads.own' : 'dogejs.donate.reads.page',
      canRead,
      pausedUntil: (e) => {
        const r = rateLimited(e);
        return r ? (r.retryAt ?? Date.now() + 60_000) : undefined;
      },
      onState: (s, fresh) => {
        view.setState(s, price);
        const d = fresh[0];
        if (d) {
          view.thank(d);
          setWaiting(view, false);
        }
      },
    });
    reader.start();
  }

  function toggleFree(on: boolean): void {
    setFreeAllowed(on);
    free.on = on;
    connect();
  }

  // A fiat goal needs the day's price (CoinGecko, once now and every 10 minutes while open and online).
  const goal = page.goal;
  if (goal.kind === 'fiat') {
    const getPrice = async (): Promise<void> => {
      if (canRead() !== 'yes') return;
      const q = await fetchQuote((u, i) => fetch(u, i), goal.currency);
      if (q) {
        price = BigInt(q.priceE8);
        if (reader) view.setState(reader.state, price);
      }
    };
    void getPrice();
    setInterval(() => void getPrice(), 10 * 60_000);
  }

  connect();
  document.addEventListener('visibilitychange', () => reader?.wake());
  window.addEventListener('online', () => reader?.wake());
  window.addEventListener('offline', () => reader?.wake());
  setInterval(() => view.tick(), 60_000);
  window.addEventListener('pagehide', () => reader?.stop());
}

function boot(): void {
  applyStrings();
  const { page: frag, opts } = splitHash(location.hash);
  if (opts.get('embed') === '1') document.documentElement.setAttribute('data-embed', '1');
  if (!frag) return invalid(true);
  const r = decodePage(frag);
  if (!r.ok) return invalid(false);
  document.body.setAttribute('data-has-page', '1');
  if (r.page.theme === 'dark') host.closest('main')?.setAttribute('data-dark', '');
  start(r.page, `${location.origin}${location.pathname}#${frag}`);
}
window.addEventListener('hashchange', () => location.reload());
boot();
