# Yoto label maker

A browser-only tool that turns a color photo into a cut-ready portrait
monochrome label for a standard Yoto card. It supports 4 × 6 and 4 × 3 thermal
label stock and prints directly to a Nelko PL70e-BT over Bluetooth.

Add a title to letter it in a strip across the top or bottom of the photo, or leave
out the photo to print the title on its own.

Photos never leave the browser. The preview, PNG, PDF, and printed label all use
the same 1-bit raster.

## Printing

- **Laptop (Chrome or Edge):** connect the printer, then print over Bluetooth.
- **iPhone:** Safari and Chrome have no Web Bluetooth. Tap **Share label**, open the
  PDF in Nelko's Shipping Printer Pro app, and set the paper to the label size.
- **Other browsers:** save the PDF and print it at 100% scale.

The preview shows 4 × 3 stock standing 4 inches tall with the card upright. The
app turns it to match the way the label feeds through the printer.

## Development

```bash
npm install
npm run dev
```

## Checks

```bash
npm run lint
npm test
npm run build
```

## Deployment

Cloudflare Workers Builds deploys `main` to
[`yoto-label.b4rry.net`](https://yoto-label.b4rry.net) and creates preview
deployments for pull requests. See [`docs/deployment.md`](docs/deployment.md).

## Design system

The interface uses
[`elithrar/crayons.css`](https://github.com/elithrar/crayons.css), including its
accessible Base UI-backed controls, paper surfaces, hand-drawn typography, and
color system.
