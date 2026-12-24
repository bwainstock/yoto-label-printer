# Repository Instructions

## Objective

Maintain a private-by-design, browser-only photo label maker for standard Yoto
cards printed on 4 × 6 or 4 × 3 thermal label stock.

## Invariants

- Photos stay in the browser. Do not add uploads, accounts, analytics, or a backend.
- The printed artwork is always portrait, 54 × 85.6 mm, with a 3.18 mm corner radius.
- Preview, PNG, label PDF, and printed output come from the same monochrome canvas.
- The preview always shows the card upright. 4 × 3 stock is shown standing on its
  3-inch edge, 4 inches tall. Only the printed and PDF output turns it 90°, because
  the printer feeds the 4-inch edge as the width.
- Keep 4 × 6 and 4 × 3 as the only supported stock sizes.
- On small screens the page never scrolls: the whole label stays visible above a
  bottom toolbar, and opening a panel shrinks the label instead of covering it.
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
