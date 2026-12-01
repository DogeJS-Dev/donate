import type { DonatePage } from '../src/index.js';
const A = 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5';
const D = 100_000_000n;
export const base: DonatePage = {
  address: A, name: 'Riverside Animal Rescue', about: 'Food, beds and vet care.', goal: { kind: 'doge', koinu: 5000n * D },
  amounts: [10n * D, 25n * D, 50n * D, 100n * D], accent: '#c98a00', thanks: 'Thank you!', since: 1_795_000_000, picture: '', theme: 'light', server: '',
};
