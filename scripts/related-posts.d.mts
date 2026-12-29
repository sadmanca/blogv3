export interface RelatedPostsResult {
  posts: number
  embedded: number
  cached: number
  fallback: boolean
  neurons: number
  inputTokens: number
  path: string
  warnings: string[]
}

export function generateRelatedPosts(): Promise<RelatedPostsResult>
