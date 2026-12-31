export interface PhotoItem {
  id: string
  src: string
  width: number
  height: number
  alt: string
  caption: string
  location?: string
  /** Coarse album key used by the /photos/ album filter chips. */
  album?: string
  /** Human-readable date label shown in the viewer + timeline. */
  date?: string
  /** Approximate ISO date (YYYY, YYYY-MM, or YYYY-MM-DD) used to sort/group the timeline. */
  takenAt?: string
  credit?: string
  /** Optional blog post this photo appears in. */
  href?: string
  linkLabel?: string
}

export type PhotoDefinition = PhotoItem
