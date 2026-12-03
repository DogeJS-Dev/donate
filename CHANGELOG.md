# Changelog

## 0.4.1 (2026-12-03)

### Changed
- The free public services are now a pool: Dogechain.com and SoChain are asked first, BlockCypher and Blockchair after. When one is at its limit or not answering, the next one answers, so the page keeps working. (backends 0.4.0)

## 0.4.0 (2026-12-02)

### Added (the donation page, /d/)

- Under the name: a green **Verified** badge with the owner's website or profile when the page's address is on the
  public verified list (https://github.com/DogeJS-Dev/verified), otherwise a "Why not verified?" link with a short
  explanation. Not shown in the maker's preview.

## 0.3.0 (2026-12-01)

### Changed (the maker, /donate/app/)
- Simple | Advanced (from `/forms.js`, `shared/form-flow.ts`). Simple is the default: one question per screen in the
  same card, asked by Doge in a speech bubble, with a green progress bar ("2 of 5"), a green check in the field once
  the answer is good, a big Next (Enter works, Back always there) and a short coin burst at the finish (none with
  reduced motion). Five steps: name, short description (Skip), address, "Want a goal?" (two big cards), goal amount
  with the currency as chips. Advanced shows every setting on the one page: the "More options" sections are now a
  "More settings" section in the form (no gear), with a tick on each section that is set, and a sticky Create button.
- The choice is remembered on the device and shared by every maker; switching keeps every answer.
- Paper sizes for the poster are cards; the static page carries the words for the steps (`ask.*`, `yay.*`,
  `flow.*` in the string table; `data-t-ask` / `data-t-yay` in the HTML).
- Editing a page from My pages starts the Simple steps again at question one with its answers (`fx:filled`).

### Unchanged
- The link format, `/d/`, the overlay and My pages storage. `d.js` and `overlay.js` are rebuilt only because the
  string table they share grew.

## 0.2.0 (2026-12-01)

### Changed (the maker, /donate/app/)
- New look from the shared maker form system (`fx-` classes in `apps.css`, behaviour in `/forms.js`): numbered
  sections ("1 Your cause", "2 Where donations go", "3 Goal"), 52 px fields with line icons, the goal as one field
  with its currency joined to it, Paste and Scan inside the address field, a tick and the address shortened
  (first and last five characters) once it is accepted, messages that stay calm while typing and turn red only after
  the field is left (`aria-invalid` then), "{n} left" only near a limit, one big "Create page" button with "More
  options" beside it showing how many options are set.
- The live preview sits in a phone frame beside the form on desktop; on phones and tablets a "Form | Preview"
  switch shows one or the other, and the Create bar stays at the bottom of the screen.
- The result is a "Your donation page is ready" panel: link and Copy in one box, Share/Open/Email/Text/Post on X as
  tiles, QR code with Download QR beside it, and the embed, print and overlay options as tidy folding rows with an icon
  and one line each. Overlay options use switches.
- "More options" is laid out in sections with icons: a picture drop zone with thumbnail, real colour swatches with a
  tick, Light/Dark as a segmented control, switches for yes/no options.
- My pages: a friendly empty state, each saved page a small card with Copy link as the main button.
- New strings in the table (`mk.sec1..3`, `mk.sub`, `mk.paste*`, `mk.addrPh`, `mk.left`, `mk.tab*`, `mk.viewLabel`,
  `adv.setCount`, `adv.pictureDrop`, `res.sub`, `res.qrCaption`, `res.*Sub`, `mine.emptyTitle`).

### Unchanged
- Link format, saved data (`dogejs.donate.mine`), export/import, the donation page `/d/` and the overlay.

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
