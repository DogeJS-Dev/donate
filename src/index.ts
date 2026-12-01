/**
 * @dogejs/donate: donation pages for Dogecoin with a goal bar and a stream overlay. Helpers only (no DOM at
 * module top level); the pages themselves are dist/d.js, dist/overlay.js and dist/maker.js.
 */
export const VERSION = '0.1.0';
export * from './codec.js';
export * from './money.js';
export * from './donations.js';
export * from './plan.js';
export { combine, snapshotKey, DonationReader } from './reader.js';
export type { ChainSource, ReadState, ReadStatus, ReaderOptions } from './reader.js';
export { paymentUri, explorerTx, EXPLORER_TX } from './uri.js';
export { goalView, goalLabel, ago, onAccent, initialOf, dogeText } from './view.js';
export type { GoalView } from './view.js';
export { frameSnippet, buttonSnippet, escHtml } from './embed.js';
export { PageStore, MINE_KEY, EXPORT_KIND, newId } from './mine.js';
export type { SavedPage } from './mine.js';
export { EN, t, setStrings } from './strings.js';
export type { StringKey, Table } from './strings.js';
