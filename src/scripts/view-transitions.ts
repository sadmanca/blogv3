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
const INITIAL_VALUE = 0.25
const TRICKLE_VALUE = 0.03
const TRICKLE_INTERVAL = 150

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

  progress = Math.random() * INITIAL_VALUE
  setProgress(progress)
  trickleTimer = window.setInterval(() => {
    setProgress(progress + Math.random() * TRICKLE_VALUE)
  }, TRICKLE_INTERVAL)
}

function completeProgress() {
  stopTrickle()
  const bar = getProgressBar()
  if (!bar) return

  // Jump straight to 100% so the old-page snapshot captures a full bar.
  bar.style.transition = 'none'
  bar.style.opacity = '1'
  progress = 1
  bar.style.setProperty('--progress', '1')
}

document.addEventListener('astro:before-preparation', (event) => {
  startProgress()
  // If another navigation interrupts this one, hide instead of leaving the
  // bar stuck at its current progress.
  event.signal.addEventListener('abort', hideProgress, { once: true })
})

document.addEventListener('astro:after-preparation', completeProgress)
document.addEventListener('astro:before-swap', stopTrickle)
document.addEventListener('astro:page-load', () => {
  stopTrickle()
  progress = 0
})
