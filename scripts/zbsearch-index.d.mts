export interface ZbsearchIndexResult {
  records: number
  payloadPath: string
  staticFiles: number
}

export function generateZbsearchIndex(): Promise<ZbsearchIndexResult>
