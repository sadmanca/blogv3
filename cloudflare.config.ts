import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'blogv3',
    compatibilityDate: '2026-09-23',
    env: {
      AI: bindings.ai({ dev: { remote: true } }),
      RATE_LIMITER: bindings.rateLimit({
        namespace: '20261229',
        simple: { limit: 6, period: 60 },
      }),
    },
  },
})
