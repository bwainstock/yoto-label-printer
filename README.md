# Yoto label maker

A browser-only tool that turns a color photo into a cut-ready portrait
monochrome label for a standard Yoto card. It supports 4 × 6 and 4 × 3 thermal
label stock and prints directly to a Nelko PL70e-BT over Bluetooth.

Photos never leave the browser. The preview, downloaded PNG, and printed label
all use the same 1-bit raster.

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
