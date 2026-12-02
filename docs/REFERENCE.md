# @dogejs/donate

> The full reference. The short overview, screenshots and status are in the [README](../README.md).

Donation pages for Dogecoin, with a live goal bar, a printable QR poster and a stream overlay for OBS and
Streamlabs. Static files only: no server, no account, no fees, and DogeJS never holds funds. The whole page lives in
the link (after `#`), and the totals are read from the Dogecoin chain in the visitor's own browser.

- Maker: https://dogejs.com/donate/app/
- Page: `https://dogejs.com/d/#1.<base64url(JSON + CRC-32)>`
- Overlay: `https://dogejs.com/d/overlay/#1.<…>&w=480&theme=dark&sound=1`
- Docs: https://dogejs.com/donate/#docs

## The maker

0.3.0: the maker opens in Simple (one question per screen, five steps, a green progress bar, Doge asking) with a switch to Advanced (every setting on one page). Both use the same fields, so they make the same link.

0.2.0: the maker at `/donate/app/` is built on the site's form system (`fx-` classes in `apps.css`, behaviour in `/forms.js` from `@dogejs/links`): numbered sections, Paste/Scan and a short-address check in the address field, the goal with its currency joined to it, the live preview in a phone frame (a Form | Preview switch on phones), and a "Your donation page is ready" panel. The page needs `/forms.js` next to `apps.css`; without it the form still works, only the extras (tick, Paste, counts) are missing.

## Build

```sh
npm run build      # dist/d.js, dist/overlay.js, dist/maker.js (browser IIFEs) and dist/index.mjs (helpers)
npm run site       # build, copy the three page scripts into the website and rewrite the maker's markup
npm test           # 39 tests (vitest, jsdom for the page)
npm run typecheck
```

Never put a `.mjs` file on the website: static hosts serve it with the wrong type. The page scripts are `.js`.

## Use from code

```js
import { encodePage, decodePage, pageUrl, donationsTo, total } from '@dogejs/donate';

const fragment = encodePage({
  address: 'DEAisrs43iFjSGSXnqKrZ5s5BbAhzv5zA5', name: 'Riverside Animal Rescue', about: '',
  goal: { kind: 'doge', koinu: 500_000_000_000n }, amounts: [1_000_000_000n, 2_500_000_000n],
  accent: '#1f8a5b', thanks: '', since: 0, picture: '', theme: 'light', server: '',
});
console.log(pageUrl(fragment));
```

`decodePage` checks every field (main network address, text cleaned of control and bidirectional characters and
markup brackets, canonical amounts, colour, picture bytes, server URL) and never throws. `donationsTo(address, txs,
since)` turns a backend's transactions into donations: outputs to the address, minus the owner's own spends and
confirmed payments before `since`. All amounts are bigint koinu.

## The reading budget

The free public service (BlockCypher) allows 3 requests a second, 100 an hour and 1,000 a day per IP address. One
reading is one request. Page: every 3 minutes while visible (every 30 s for 10 minutes after a donor taps Open in
wallet or Copy address), capped at 40 an hour and 250 a day per browser. Overlay: every 60 s, every 3 minutes after
450 readings in a day, capped at 60 an hour and 700 a day. Both on one computer: at most 100 an hour and 950 a day.
Every visitor's browser has its own allowance. A failed or paused reading keeps the last known figures.

## Translating

Every visible word is in `src/strings.ts` (`EN`). Copy the table, translate the values, and call
`setStrings(table, 'de')`. The maker's static HTML is generated from the same table (`scripts/maker-html.py`).

## Security notes

Anyone can make a link, so the page shows the receiving address in full with one line asking visitors to check it
matches the one the organiser published. Text from the link is only ever added as text. Pictures are a checked
WebP/JPEG/PNG `data:` URL (never SVG) or an `https://` address loaded with `referrerpolicy=no-referrer`.
