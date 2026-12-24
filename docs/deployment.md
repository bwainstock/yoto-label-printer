# Deployment

## Production

- Worker: `yoto-label-printer`
- Domain: `https://yoto-label.b4rry.net`
- Production branch: `main`
- Hosting: Cloudflare Worker with Static Assets

## Workers Builds

Cloudflare connects directly to `bwainstock/yoto-label-printer`.

```text
Production build command: npm test && npm run build
Production deploy command: npm run deploy:prebuilt
Preview build command: leave empty
Preview deploy command: npm run deploy:preview
Root directory: /
```

Commits to `main` deploy production. Pushes to pull-request branches create or
update isolated Worker Previews, while GitHub Actions runs the project checks.

Do not commit tokens, account IDs, generated `.cloudflare` state, or build
output.
