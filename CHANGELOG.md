# Changelog

## 0.1.0 (2026-12-01)

First release: DogeJS Donate, donation pages for charities, community projects and streamers. Static files only,
no server, no account; donations go straight to the owner's address.

- **Maker** (`/donate/app/`): name, address (pasted or scanned with the browser's own QR reader, checked, main
  network only; private keys and recovery phrases are cleared), short description, optional goal in DOGE or USD, EUR,
  GBP, CAD, AUD. Live preview. "More options": picture (shrunk on the device until it fits in the link, or an https
  picture address), up to four suggested amounts, accent colour, thank-you message, campaign start, light or dark,
  own server. Result: link, QR, Copy, Share, Email, Text, Post on X, Download QR, embed code (frame and button),
  printable poster (A4, US Letter, small card), stream overlay link with options. My pages: list, edit, duplicate,
  delete with Undo, export and import (JSON).
- **Donation page** (`/d/#1.…`): cause, picture, goal bar from the address's real received total, number of
  donations, recent donations (amount, time, explorer link; never names), suggested amounts that make a
  `dogecoin:` link and QR, Open in wallet, Copy address, a thank-you when a new donation arrives while the page is
  open, Share. Never a made-up zero: last known figures with "could not update", "paused" or "offline". Embed mode
  (`&embed=1`).
- **Stream overlay** (`/d/overlay/#1.…&w=…`): transparent goal bar and a Doge alert with coins and an optional chime
  for each new donation; width, position, theme, sound, reduced motion, minimum amount, test button.
- **Reading budget** (`plan.ts`): page every 3 min (30 s for 10 min after a donor opens their wallet), at most 40 an
  hour and 250 a day per browser; overlay every 60 s, then every 3 min after 450 readings, at most 700 a day.
- **Package API**: link encoding, totals in exact koinu (bigint), campaign start filter, merging readings, the
  schedule, `DonationReader`, embed snippets, `PageStore`, and the string table (`EN`, `t`, `setStrings`).
- Shared (backward compatible additions): `shared/fragment.ts` (link envelope), `shared/plain-text.ts`.
