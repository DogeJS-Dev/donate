// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { decodePage, encodePage, type Donation } from '../src/index.js';
import { renderPage } from '../src/render.js';
import { packFragment } from '../shared/fragment.js';
import { base } from './fixtures.js';

const D = 100_000_000n;
const hostile = '<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>';

function draw(fragment: string) {
  const r = decodePage(fragment);
  if (!r.ok) throw new Error(r.reason);
  const host = document.createElement('div');
  document.body.append(host);
  return { host, view: renderPage(host, r.page, { url: 'https://dogejs.com/d/#' + fragment }) };
}

describe('the donation page draws link text as text only', () => {
  it('hostile names, descriptions and thank-you text create no elements and run nothing', () => {
    const f = packFragment(1, ['m', base.address, hostile.slice(0, 60), hostile, 'd', '100', ['10'], '#c98a00', hostile.slice(0, 140), 0, '', 'l', '']);
    const { host, view } = draw(f);
    expect(host.querySelectorAll('script').length).toBe(0);
    expect([...host.querySelectorAll('img')].every((i) => !i.hasAttribute('onerror'))).toBe(true);
    expect(host.querySelector('.dn-name')?.textContent).toBe('img src=x onerror="window.__pwned=1"scriptwindow.__pwned');
    expect(host.querySelector('.dn-name')?.children.length).toBe(0);
    expect(host.querySelector('.dn-about')?.children.length).toBe(0);
    expect(host.innerHTML).not.toContain('<script');
    view.thank({ txid: 'a'.repeat(64), koinu: 5n * D, time: undefined, confirmed: false } as Donation);
    expect(host.querySelector('.dn-thanks-m')?.children.length).toBe(0);
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });

  it('shows the address in full with the one calm check line, and a dogecoin: link for the chosen amount', () => {
    const { host } = draw(encodePage(base));
    expect(host.querySelector('.dn-addr')?.textContent).toBe(base.address);
    expect(host.querySelector('.dn-check')?.textContent).toBe('Check that this matches the address Riverside Animal Rescue has published.');
    const wallet = host.querySelector<HTMLAnchorElement>('.dn-wallet');
    expect(wallet?.getAttribute('href')).toBe(`dogecoin:${base.address}?amount=25&label=Riverside%20Animal%20Rescue`);
    (host.querySelectorAll<HTMLButtonElement>('.dn-chip')[2] as HTMLButtonElement).click();
    expect(wallet?.getAttribute('href')).toContain('amount=50&');
    expect(host.querySelector('.dn-qr svg')).not.toBeNull();
  });

  it('before any reading the goal is shown alone, never as zero raised', () => {
    const { host, view } = draw(encodePage(base));
    view.setState({ status: 'loading', snapshot: null }, null);
    expect(host.querySelector('.dn-big')?.textContent).toBe('');
    expect(host.querySelector('.dn-sub')?.textContent).toBe('Goal: 5,000 DOGE');
    expect((host.querySelector('.dn-bar') as HTMLElement).hidden).toBe(true);
    expect(host.textContent).not.toMatch(/\b0 DOGE raised/);
    view.setState({ status: 'failed', snapshot: null }, null);
    expect(host.querySelector('.dn-live')?.textContent).toContain('could not be read');
  });

  it('a failed update keeps the last figures and says when they are from', () => {
    const { host, view } = draw(encodePage(base));
    const snap = { at: Date.now() - 600_000, partial: false, donations: [{ txid: 'b'.repeat(64), koinu: 1250n * D, time: Math.floor(Date.now() / 1000) - 3600, confirmed: true }] };
    view.setState({ status: 'failed', snapshot: snap }, null);
    expect(host.querySelector('.dn-big')?.textContent).toBe('1,250 DOGE raised');
    expect(host.querySelector('.dn-bar')?.getAttribute('aria-valuenow')).toBe('25');
    expect(host.querySelector('.dn-live')?.textContent).toMatch(/^Could not update just now\. Showing the figures from /);
    expect(host.querySelector('.dn-list a')?.getAttribute('href')).toBe('https://dogechain.com/tx/' + 'b'.repeat(64));
    expect(host.querySelector('.dn-list')?.textContent).not.toMatch(/D[1-9A-HJ-NP-Za-km-z]{25,}/); // never who gave
  });

  it('a picture from the link is set only as a checked data: or https: address', () => {
    const { host } = draw(encodePage({ ...base, picture: 'https://cdn.example.org/logo.png' }));
    const img = host.querySelector<HTMLImageElement>('img.dn-pic');
    expect(img?.getAttribute('src')).toBe('https://cdn.example.org/logo.png');
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');
  });
});
