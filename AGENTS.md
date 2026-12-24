# Repository Instructions

## Objective

Maintain a private-by-design, browser-only photo label maker for standard Yoto
cards printed on 4 × 6 or 4 × 3 thermal label stock.

## Invariants

- Photos stay in the browser. Do not add uploads, accounts, analytics, or a backend.
- The printed artwork is always portrait, 54 × 85.6 mm, with a 3.18 mm corner radius.
- Preview, PNG, label PDF, and printed output come from the same monochrome canvas.
- On 4 × 3 stock the card is turned 90° clockwise, because 85.6 mm is taller than
  3 inches. The preview must always show the card the way it prints, including
  before a photo is added.
- Keep 4 × 6 and 4 × 3 as the only supported stock sizes.
- Printing goes directly to a Nelko PL70e-BT over Web Bluetooth at 203 DPI. Browsers
  without Web Bluetooth (all of iPhone) share a label-sized PDF instead.
- Production and preview deployments are owned by Cloudflare Workers Builds.

## Validation

Run:

```bash
npm run lint
npm test
npm run build
```

Physically print after changing sizing, crop, tonal processing, dithering, cut
border, or print CSS.
