# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Anyone splitting a restaurant bill, including people who have never seen the app before. The main user is the one who takes charge when the check arrives: at the table, on their phone, adding the people, photographing the receipt and marking who had what.

Secondary: everyone else at the table, who opens a shared link to a read-only page with each person's total and breakdown. They need no app, account or setup.

## Product Purpose

Work out what each person owes from what they actually had, with tax and tip shared in proportion, and send everyone their total. Success is that each person can see why they owe their amount and accepts it.

## Positioning

A split by what each person had, read from a photo of the receipt, with no accounts and nothing for friends to install. Split data stays on the device or inside the share link.

## Operating Context

- Used at a restaurant table, on a phone, often just before people leave.
- The input is a paper receipt that may be crumpled, badly lit or handwritten, so the scan can be wrong and is checked by the user before anything is assigned.
- Flow: who's splitting, scan receipt, review items, assign items, totals. Manual entry replaces the scan when needed.
- Results leave the app as a share link, a QR code, copied text or a Venmo request.
- A split can be interrupted and resumed. Saved groups and past splits support repeat use.

## Capabilities and Constraints

- Receipt reading: Azure Document Intelligence, with Claude vision as a backup and second check.
- Shared items divide evenly; tax and tip follow each person's share of the items, split evenly when every item is 0.00.
- Currency is read from the receipt and can be corrected. Venmo requests appear only for US dollars.
- Interface text is English only; receipts in other languages are read and item names kept as printed.
- No database and no user accounts. History is in IndexedDB; groups, names, Venmo handle and the draft are in localStorage.
- Share links contain the whole split, including names and Venmo handles.
- Distributed as a web app that can be added to the home screen. No native apps, by choice.
- Scanning is rate limited per IP when Upstash is configured; the endpoint has no authentication.

## Brand Commitments

- Name: CheckPlease.
- Tagline in the README: "Split the bill, not the friendship."
- Keep the current look: dark background, gold accent, receipt-style cards and Playfair headings. Future design work refines within it.
- Icons and manifest: `src/app/favicon.ico`, `src/app/apple-icon.png`, `public/icon-192.png`, `public/icon-512.png`, `public/manifest.json`.

## Evidence on Hand

No testimonials, user numbers, reviews, press or benchmarks. Do not invent any.

## Product Principles

1. Fair and clear math comes first. When goals collide, showing people why they owe an amount wins over saving a tap.
2. Make sense on first use. A stranger should get through a split without prior knowledge.
3. The user has the last word on the receipt: the scan is a starting point to check, and doubtful values are flagged.
4. Friends need nothing: no account, no install.

## Accessibility & Inclusion

The project states WCAG 2.1 AA: every control reachable by keyboard, fields labelled, status changes announced, errors never signalled by color alone. Not yet checked on real phones, in Safari or Firefox, or with a screen reader.
