/** The `dogecoin:` payment link a wallet opens (BIP 21 style: address, optional amount and label). */
import { dogePlain } from './money.js';

export function paymentUri(address: string, koinu: bigint | null, label = ''): string {
  const q: string[] = [];
  if (koinu !== null && koinu > 0n) q.push('amount=' + dogePlain(koinu));
  const l = label.trim().slice(0, 60);
  if (l) q.push('label=' + encodeURIComponent(l));
  return `dogecoin:${address}${q.length ? '?' + q.join('&') : ''}`;
}

/** Block explorer page for a transaction (the same explorer as the Watch app's default). */
export const EXPLORER_TX = 'https://dogechain.com/tx/';
export function explorerTx(txid: string): string {
  return /^[0-9a-f]{64}$/.test(txid) ? EXPLORER_TX + txid : EXPLORER_TX;
}
