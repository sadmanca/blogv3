/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  export interface WorkersAiBinding {
    run: (model: string, input: unknown) => Promise<unknown>
  }

  export interface RateLimitBinding {
    limit: (options: { key: string }) => Promise<{ success: boolean }>
  }

  export interface AssetsBinding {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  }

  export const env: {
    AI?: WorkersAiBinding
    RATE_LIMITER?: RateLimitBinding
    ASSETS?: AssetsBinding
  }
}
