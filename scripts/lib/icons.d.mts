export interface LookupIconResult {
  body: string
  width: number
  height: number
  left: number
  top: number
}

export function lookupIcon(iconName: string | undefined, fallback?: string): LookupIconResult
export function renderIconSvg(iconName: string | undefined, color?: string, fallback?: string): string
export function renderIconDataUri(iconName: string | undefined, color?: string, fallback?: string): string
