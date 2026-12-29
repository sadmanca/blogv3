export const TRAKT_TOKEN_KEY: string
export const DEFAULT_KV_NAMESPACE_TITLE: string

export interface TraktKvConfig {
  namespaceId?: string
  namespaceTitle?: string
}

export interface TraktTokenConfig extends TraktKvConfig {
  clientId: string
  clientSecret?: string
  redirectUri: string
}

export interface TraktTokenState {
  access_token: string
  refresh_token: string
  token_type?: string
  scope?: string
  expires_at: number
  obtained_at: string
  updated_at: string
}

export function loadDotEnv(filePath?: string): void
export function resolveKvNamespaceId(config?: TraktKvConfig): Promise<string>
export function readKvJson(key: string, config?: TraktKvConfig): Promise<unknown | null>
export function writeKvJson(key: string, value: unknown, config?: TraktKvConfig): Promise<void>
export function readTraktTokenState(
  config?: TraktKvConfig,
): Promise<TraktTokenState | null>
export function writeTraktTokenState(
  config: TraktKvConfig,
  state: TraktTokenState,
): Promise<void>
export function normalizeTokenResponse(
  data: Record<string, unknown>,
): TraktTokenState
export function getTraktAccessToken(
  config: TraktTokenConfig,
  options?: { forceRefresh?: boolean },
): Promise<string>
export function resetTraktTokenCache(): void
