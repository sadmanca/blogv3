export interface LqipMapResult {
  generated: number
  failed: number
  path: string
}

export function generateLqipMap(): Promise<LqipMapResult>
