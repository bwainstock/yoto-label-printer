import { defineConfig } from 'cf/config'

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: 'yoto-label-printer',
    compatibilityDate: '2026-12-24',
    domains: isPreview ? [] : ['yoto-label.b4rry.net'],
    workersDev: false,
    previewUrls: true,
    assets: {
      notFoundHandling: 'single-page-application',
    },
  },
}))
