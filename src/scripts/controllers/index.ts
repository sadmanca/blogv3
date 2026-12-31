import * as arcade from './arcade'
import * as dockGrid from './dock-grid'
import * as guestbook from './guestbook'
import * as katex from './katex'
import * as library from './library'
import * as linkPreviews from './link-previews'
import * as mediaGrid from './media-grid'
import * as photos from './photos'
import * as readingProgress from './reading-progress'
import * as scrollProgress from './scroll-progress'
import * as seasonal from './seasonal'
import * as stories from './stories'
import * as subpostsHeader from './subposts-header'
import * as subpostsSidebar from './subposts-sidebar'
import * as tocHeader from './toc-header'
import * as tocSidebar from './toc-sidebar'

export type Controller = {
  init: () => void
  cleanup: () => void
}

/**
 * Controllers live here — outside the component markup — rather than in a
 * <script> inside the component they drive. Astro's ClientRouter executes
 * scripts from the new page only once (identical scripts are skipped), so a
 * script defined next to its markup would not run on every client-side
 * navigation.
 *
 * Each init() re-queries its own DOM and bails when absent, so loading every
 * controller on every page is safe.
 */
const controllers: Controller[] = [
  arcade,
  dockGrid,
  guestbook,
  tocSidebar,
  tocHeader,
  subpostsSidebar,
  subpostsHeader,
  readingProgress,
  scrollProgress,
  seasonal,
  stories,
  photos,
  library,
  mediaGrid,
  linkPreviews,
  katex,
]

export function initAll() {
  controllers.forEach((controller) => controller.init())
}

export function cleanupAll() {
  controllers.forEach((controller) => controller.cleanup())
}
