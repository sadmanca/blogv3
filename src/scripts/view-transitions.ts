import { cleanupAll, initAll } from './controllers'

// Controllers live outside the swapped page content rather than in a <script>
// inside the component they drive. Astro only executes scripts from the new
// page once (or skips identical scripts), so a controller defined next to its
// markup would not run on every client-side navigation.
//
// Each init() re-queries its own DOM and bails when absent, so loading every
// controller on every page is safe.
document.addEventListener('astro:before-swap', cleanupAll)
document.addEventListener('astro:after-swap', initAll)

// Controllers that are present on the initial hard load also need to start
// there: astro:after-swap only fires for router navigations.
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initAll, { once: true })
} else {
  initAll()
}

// ── Page transition progress bar ──────────────────────────────────────────
// A fixed 3px bar at the top of the viewport that trickles forward while the
// next page is being fetched, jumps to 100% when it's ready, and is replaced
// by the hidden bar on the new page during the swap (so it fades out with the
// old page snapshot in the view transition).

const MIN_VALUE = 0.1
const INITIAL_VALUE = 0.15
const INITIAL_RANGE = 0.15
const MAX_TRICKLE = 0.9
const TRICKLE_VALUE = 0.02
const TRICKLE_RANGE = 0.04
const TRICKLE_INTERVAL = 200

// Keep in sync with the `page-leave` animation duration and the progress bar's
// transform transition duration in global.css.
const PAGE_FADE_OUT_MS = 400
const PROGRESS_COMPLETE_MS = 220

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Resolves once the immediate fade-out of the current page content has
 * finished. Called after adding `page-is-leaving` on navigation start; the
 * loader is held until this settles so fast (e.g. prefetched) navigations
 * still get a complete fade-out before the new page fades in.
 */
function waitForPageFadeOut() {
  if (prefersReducedMotion()) return Promise.resolve()

  const content = document.getElementById('page-content')
  if (!content) return Promise.resolve()

  // A previous navigation may already have finished fading the page out.
  if (parseFloat(window.getComputedStyle(content).opacity) <= 0.01) {
    return Promise.resolve()
  }

  return new Promise<void>((resolve) => {
    let settled = false

    const finish = () => {
      if (settled) return
      settled = true
      content.removeEventListener('animationend', onEnd)
      resolve()
    }

    const onEnd = (event: AnimationEvent) => {
      if (event.target === content && event.animationName === 'page-leave') {
        finish()
      }
    }

    content.addEventListener('animationend', onEnd)
    // Fallback in case animationend never fires.
    window.setTimeout(finish, PAGE_FADE_OUT_MS + 80)
  })
}

// ── Transition shimmer ────────────────────────────────────────────────────
// If the next page is still loading after the old content has faded out,
// reveal a lightweight skeleton/shimmer in the content area so the wait never
// looks dead. Fast navigations never trigger it; once shown it stays in the
// old-page snapshot and dissolves into the new page's fade-in.

const SHIMMER_REVEAL_DELAY_MS = PAGE_FADE_OUT_MS + 40

let shimmerToken = 0
let shimmerTimer: number | undefined

function getShimmer() {
  return document.getElementById('page-transition-shimmer')
}

function getShimmerKind(pathname: string) {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (/^\/blog\/\d+$/.test(path)) return 'listing'
  if (path === '/blog') return 'listing'
  if (path.startsWith('/blog/')) return 'post'
  if (path === '/reading') return 'grid'
  if (path === '/tags' || path.startsWith('/tags/')) return 'listing'
  return 'generic'
}

function stopShimmerTimer() {
  if (shimmerTimer !== undefined) {
    window.clearTimeout(shimmerTimer)
    shimmerTimer = undefined
  }
}

function showShimmer(kind: string) {
  const shimmer = getShimmer()
  if (!shimmer) return

  const chrome = document.getElementById('site-top-chrome')
  const chromeHeight = chrome ? Math.round(chrome.getBoundingClientRect().height) : 76
  shimmer.style.top = `${chromeHeight}px`
  shimmer.dataset.kind = kind
  shimmer.classList.add('is-visible')
}

function hideShimmer() {
  stopShimmerTimer()
  const shimmer = getShimmer()
  if (shimmer) shimmer.classList.remove('is-visible')
}

let progress = 0
let trickleTimer: number | undefined

function getProgressBar() {
  return document.getElementById('page-progress-bar')
}

function setProgress(value: number) {
  progress = Math.min(1, Math.max(MIN_VALUE, value))
  const bar = getProgressBar()
  if (bar) bar.style.setProperty('--progress', String(progress))
}

function stopTrickle() {
  if (trickleTimer !== undefined) {
    window.clearInterval(trickleTimer)
    trickleTimer = undefined
  }
}

function hideProgress() {
  stopTrickle()
  const bar = getProgressBar()
  if (bar) bar.style.opacity = '0'
}

function startProgress() {
  stopTrickle()
  progress = 0
  const bar = getProgressBar()
  if (!bar) return

  // Show the bar at 0% immediately (without transitioning in from a previous
  // hidden state), then animate to its initial value on the next frame.
  bar.style.transition = 'none'
  bar.style.opacity = '1'
  bar.style.setProperty('--progress', '0')
  void bar.offsetWidth
  bar.style.transition = ''

  progress = INITIAL_VALUE + Math.random() * INITIAL_RANGE
  setProgress(progress)
  trickleTimer = window.setInterval(() => {
    setProgress(
      Math.min(
        MAX_TRICKLE,
        progress + TRICKLE_VALUE + Math.random() * TRICKLE_RANGE,
      ),
    )
  }, TRICKLE_INTERVAL)
}

/**
 * Smoothly completes the bar to 100%. Called as soon as the next page has
 * finished loading (not on abort), and awaited by the loader together with
 * the fade-out so the old-page snapshot captures a full bar and the fill is
 * visible rather than snapping.
 */
function fillProgress() {
  stopTrickle()
  const bar = getProgressBar()
  progress = 1
  if (!bar) return Promise.resolve()
  bar.style.opacity = '1'

  if (prefersReducedMotion()) {
    bar.style.transition = 'none'
    bar.style.setProperty('--progress', '1')
    return Promise.resolve()
  }

  return new Promise<void>((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      bar.removeEventListener('transitionend', onEnd)
      window.clearTimeout(timeout)
      resolve()
    }
    const onEnd = (event: TransitionEvent) => {
      if (event.target === bar && event.propertyName === 'transform') finish()
    }
    bar.addEventListener('transitionend', onEnd)
    const timeout = window.setTimeout(finish, PROGRESS_COMPLETE_MS + 80)
    bar.style.setProperty('--progress', '1')
  })
}

document.addEventListener('astro:before-preparation', (event) => {
  // Fade the non-navbar content out immediately on click while the next page
  // is fetched (the CSS animation is keyed off this class).
  document.documentElement.classList.add('page-is-leaving')

  startProgress()

  const token = ++shimmerToken
  let fetchDone = false
  stopShimmerTimer()
  shimmerTimer = window.setTimeout(() => {
    if (token !== shimmerToken || fetchDone) return
    showShimmer(getShimmerKind(event.to.pathname))
  }, SHIMMER_REVEAL_DELAY_MS)

  const defaultLoader = event.loader
  const fadeDone = waitForPageFadeOut()
  event.loader = async () => {
    const fetchAndFill = defaultLoader().then(async () => {
      fetchDone = true
      if (token === shimmerToken) stopShimmerTimer()
      if (event.signal.aborted || event.defaultPrevented) return
      await fillProgress()
    })
    await Promise.all([fetchAndFill, fadeDone])
  }

  // If another navigation interrupts this one, hide instead of leaving the
  // bar stuck at its current progress. The leaving class stays on so a quick
  // second navigation continues the already-started fade-out seamlessly.
  event.signal.addEventListener('abort', hideProgress, { once: true })
})

document.addEventListener('astro:before-swap', () => {
  stopTrickle()
  stopShimmerTimer()
  document.documentElement.classList.remove('page-is-leaving')
  hideShimmer()
})
document.addEventListener('astro:page-load', () => {
  stopTrickle()
  stopShimmerTimer()
  progress = 0
  document.documentElement.classList.remove('page-is-leaving')
  hideShimmer()
})
