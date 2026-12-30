export function generateSadmanGptIndex(): Promise<{
  posts: number
  chunks: number
  embedded: number
  cached: number
  fallback: boolean
  neurons: number
  inputTokens: number
  path: string
  warnings: string[]
}>
