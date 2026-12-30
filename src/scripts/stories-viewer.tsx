import * as React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import * as RamkaLightbox from '@ramka/react/lightbox'
import type { PublicStory, StorySlide } from '@/lib/story-types'

export interface StoriesCallbacks {
  /** Fired whenever a story becomes active (opening or switching via swipe/keys/buttons). */
  onOpenStory?: (id: string) => void
  onCloseStory?: (id: string) => void
}

interface OpenPayload {
  storyId: string
  stories: PublicStory[]
  callbacks: StoriesCallbacks
  trigger?: HTMLElement | null
}

interface ViewerController {
  open: (payload: OpenPayload) => void
  close: () => void
}

type StoryDir = 'next' | 'prev'

type Gesture = {
  pointerId: number
  pointerType: string
  startX: number
  startY: number
  startT: number
  lastX: number
  lastT: number
  vx: number
  axis: 'pending' | 'horizontal' | 'vertical'
  frameWidth: number
  frameLeft: number
}

const TAP_HOLD_MS = 380
const SWIPE_MIN_PX = 56
const SWIPE_RATIO = 0.2
const SWIPE_VELOCITY = 0.55
const SLIDE_OUT_MS = 170
const SLIDE_IN_MS = 240

let reactRoot: Root | null = null
let reactHost: HTMLDivElement | null = null
let controller: ViewerController | null = null
let pendingOpen: OpenPayload | null = null

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
)

const PrevIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m15 18-6-6 6-6" />
  </svg>
)

const NextIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m9 18 6-6-6-6" />
  </svg>
)

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17 17 7M7 7h10v10" />
  </svg>
)

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function StoryVideo({
  slide,
  open,
  paused,
}: {
  slide: StorySlide
  open: boolean
  paused: boolean
}) {
  const videoRef = React.useRef<HTMLVideoElement>(null)

  React.useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (open && !paused) {
      const playPromise = video.play()
      if (playPromise) playPromise.catch(() => {})
    } else {
      video.pause()
    }
  }, [open, paused])

  return (
    <video
      ref={videoRef}
      className={`st-video ${slide.fit === 'contain' ? 'is-contain' : 'is-cover'}`}
      src={slide.src}
      poster={slide.poster}
      muted
      playsInline
      preload="auto"
      aria-label={slide.alt}
      draggable={false}
    />
  )
}

function SlideMedia({ slide, open, paused }: { slide: StorySlide; open: boolean; paused: boolean }) {
  if (slide.type === 'video') {
    return (
      <>
        {slide.poster ? (
          <img className="st-slide-bg" src={slide.poster} alt="" aria-hidden="true" draggable={false} />
        ) : null}
        <StoryVideo slide={slide} open={open} paused={paused} />
      </>
    )
  }
  if (slide.fit === 'contain') {
    return (
      <>
        <img className="st-slide-bg" src={slide.src} alt="" aria-hidden="true" draggable={false} />
        <img
          className="st-media-contain"
          src={slide.src}
          alt={slide.alt}
          draggable={false}
          decoding="async"
        />
      </>
    )
  }
  return (
    <img
      className="st-media-cover"
      src={slide.src}
      alt={slide.alt}
      draggable={false}
      decoding="async"
    />
  )
}

function StoriesApp({ onReady }: { onReady: (controller: ViewerController) => void }) {
  const [stories, setStories] = React.useState<PublicStory[]>([])
  const [open, setOpen] = React.useState(false)
  const [storyIndex, setStoryIndex] = React.useState(0)
  const [slideIndex, setSlideIndex] = React.useState(0)
  const [paused, setPaused] = React.useState(false)

  const callbacksRef = React.useRef<StoriesCallbacks>({})
  const lastFocusRef = React.useRef<HTMLElement | null>(null)
  const closeNotifiedRef = React.useRef(false)

  const frameRef = React.useRef<HTMLDivElement>(null)
  const layerRef = React.useRef<HTMLDivElement>(null)
  const progressRefs = React.useRef<(HTMLSpanElement | null)[]>([])
  const elapsedRef = React.useRef(0)

  const gestureRef = React.useRef<Gesture | null>(null)
  const endGestureListenersRef = React.useRef<(() => void) | null>(null)
  const transitioningRef = React.useRef(false)
  const enterDirRef = React.useRef<StoryDir | null>(null)
  const outTimerRef = React.useRef<number | null>(null)
  const enterTimerRef = React.useRef<number | null>(null)

  const latestRef = React.useRef({ stories, storyIndex, slideIndex, open, paused })
  latestRef.current = { stories, storyIndex, slideIndex, open, paused }

  const story = stories[storyIndex] ?? null
  const slides = story?.slides ?? []
  const activeSlide = slides[slideIndex] ?? null
  const isLastSlide = slideIndex >= slides.length - 1

  const setFill = React.useCallback((index: number, scale: number) => {
    const el = progressRefs.current[index]
    if (el) el.style.transform = `scaleX(${Math.max(0, Math.min(1, scale))})`
  }, [])

  const stopGestureListeners = React.useCallback(() => {
    endGestureListenersRef.current?.()
    endGestureListenersRef.current = null
  }, [])

  const clearMotion = React.useCallback(() => {
    if (outTimerRef.current !== null) {
      window.clearTimeout(outTimerRef.current)
      outTimerRef.current = null
    }
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current)
      enterTimerRef.current = null
    }
    enterDirRef.current = null
    transitioningRef.current = false
    const layer = layerRef.current
    if (layer) {
      layer.style.transition = ''
      layer.style.transform = ''
      layer.style.opacity = ''
    }
    frameRef.current?.classList.remove('is-dragging')
  }, [])

  const closeViewer = React.useCallback(() => {
    stopGestureListeners()
    gestureRef.current = null
    clearMotion()
    setOpen(false)
    setPaused(false)
    if (!closeNotifiedRef.current) {
      closeNotifiedRef.current = true
      const current = latestRef.current
      const closingStory = current.stories[current.storyIndex]
      if (closingStory) callbacksRef.current.onCloseStory?.(closingStory.id)
    }
  }, [clearMotion, stopGestureListeners])

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) setOpen(true)
      else closeViewer()
    },
    [closeViewer],
  )

  const resetLayerPosition = React.useCallback((animate: boolean) => {
    const layer = layerRef.current
    if (!layer) return
    if (animate) {
      layer.style.transition =
        'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease'
      layer.style.transform = ''
      layer.style.opacity = ''
    } else {
      layer.style.transition = 'none'
      layer.style.transform = ''
      layer.style.opacity = ''
    }
  }, [])

  const goToStory = React.useCallback(
    (targetIndex: number, dir: StoryDir) => {
      const state = latestRef.current
      if (!state.open || transitioningRef.current) return
      if (targetIndex < 0 || targetIndex >= state.stories.length) return
      const layer = layerRef.current
      if (!layer || prefersReducedMotion()) {
        setStoryIndex(targetIndex)
        setSlideIndex(0)
        setPaused(false)
        return
      }

      transitioningRef.current = true
      setPaused(true)

      layer.style.transition =
        'transform 170ms cubic-bezier(0.16, 1, 0.3, 1), opacity 160ms ease'
      // Flush the starting state (including any in-progress drag offset) so the
      // transition runs from where the card currently sits.
      void layer.offsetWidth
      layer.style.transform =
        dir === 'next' ? 'translate3d(-105%, 0, 0)' : 'translate3d(105%, 0, 0)'
      layer.style.opacity = '0'
      enterDirRef.current = dir

      if (outTimerRef.current !== null) window.clearTimeout(outTimerRef.current)
      outTimerRef.current = window.setTimeout(() => {
        outTimerRef.current = null
        if (!latestRef.current.open) return
        setStoryIndex(targetIndex)
        setSlideIndex(0)
      }, SLIDE_OUT_MS)
    },
    [],
  )

  // Slide the new story in from the direction of travel after the index swaps.
  React.useLayoutEffect(() => {
    const dir = enterDirRef.current
    if (!dir) return
    enterDirRef.current = null
    if (enterTimerRef.current !== null) {
      window.clearTimeout(enterTimerRef.current)
      enterTimerRef.current = null
    }

    const unlock = () => {
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current)
        enterTimerRef.current = null
      }
      transitioningRef.current = false
      if (latestRef.current.open) setPaused(false)
    }

    const layer = layerRef.current
    if (!layer || prefersReducedMotion()) {
      unlock()
      return
    }

    const from = dir === 'next' ? 'translate3d(64%, 0, 0)' : 'translate3d(-64%, 0, 0)'
    layer.style.transition = 'none'
    layer.style.transform = from
    layer.style.opacity = '0.35'
    void layer.offsetWidth
    layer.style.transition = `transform ${SLIDE_IN_MS}ms cubic-bezier(0.16, 1, 0.3, 1), opacity 200ms ease`
    layer.style.transform = 'translate3d(0, 0, 0)'
    layer.style.opacity = '1'
    enterTimerRef.current = window.setTimeout(unlock, SLIDE_IN_MS + 30)
  }, [storyIndex])

  const advance = React.useCallback(() => {
    const state = latestRef.current
    if (!state.open || transitioningRef.current) return
    const current = state.stories[state.storyIndex]
    if (!current) return
    if (state.slideIndex < current.slides.length - 1) {
      setSlideIndex(state.slideIndex + 1)
      return
    }
    if (state.storyIndex < state.stories.length - 1) {
      goToStory(state.storyIndex + 1, 'next')
    } else {
      closeViewer()
    }
  }, [closeViewer, goToStory])

  const rewind = React.useCallback(() => {
    const state = latestRef.current
    if (!state.open || transitioningRef.current) return
    if (state.slideIndex > 0) {
      setSlideIndex(state.slideIndex - 1)
      return
    }
    if (state.storyIndex > 0) {
      goToStory(state.storyIndex - 1, 'prev')
    }
  }, [goToStory])

  const goNextStory = React.useCallback(() => {
    const state = latestRef.current
    if (!state.open || transitioningRef.current) return
    if (state.storyIndex < state.stories.length - 1) {
      goToStory(state.storyIndex + 1, 'next')
    } else {
      closeViewer()
    }
  }, [closeViewer, goToStory])

  const goPrevStory = React.useCallback(() => {
    const state = latestRef.current
    if (!state.open || transitioningRef.current) return
    if (state.storyIndex > 0) goToStory(state.storyIndex - 1, 'prev')
  }, [goToStory])

  const actionsRef = React.useRef({ advance, rewind, goNextStory, goPrevStory, goToStory, closeViewer })
  actionsRef.current = { advance, rewind, goNextStory, goPrevStory, goToStory, closeViewer }

  React.useEffect(() => {
    const ctrl: ViewerController = {
      open: (payload) => {
        const index = payload.stories.findIndex((item) => item.id === payload.storyId)
        if (index < 0) return
        stopGestureListeners()
        gestureRef.current = null
        clearMotion()
        callbacksRef.current = payload.callbacks
        lastFocusRef.current =
          payload.trigger ??
          (document.activeElement instanceof HTMLElement ? document.activeElement : null)
        closeNotifiedRef.current = false
        elapsedRef.current = 0
        setStories(payload.stories)
        setStoryIndex(index)
        setSlideIndex(0)
        setPaused(false)
        setOpen(true)
      },
      close: () => setOpen(false),
    }
    onReady(ctrl)
  }, [clearMotion, onReady, stopGestureListeners])

  React.useEffect(
    () => () => {
      stopGestureListeners()
      if (outTimerRef.current !== null) {
        window.clearTimeout(outTimerRef.current)
        outTimerRef.current = null
      }
      if (enterTimerRef.current !== null) {
        window.clearTimeout(enterTimerRef.current)
        enterTimerRef.current = null
      }
    },
    [stopGestureListeners],
  )

  // Notify when a story becomes active (open or switch) so URL/seen state can sync.
  React.useEffect(() => {
    if (open && story) callbacksRef.current.onOpenStory?.(story.id)
  }, [open, story?.id])

  // Reset the timer + progress bar fills whenever the story or slide changes.
  React.useEffect(() => {
    elapsedRef.current = 0
    for (const [index] of slides.entries()) {
      setFill(index, index < slideIndex ? 1 : 0)
    }
  }, [storyIndex, slideIndex, slides.length, setFill])

  // Auto-advance timer + smooth progress bar animation (paused while holding/dragging).
  React.useEffect(() => {
    if (!open || !activeSlide || paused) return
    let cancelled = false
    let frame = 0
    let last = performance.now()
    const slide = activeSlide
    const isLast = slideIndex >= slides.length - 1

    const tick = (now: number) => {
      if (cancelled) return
      const delta = Math.min(250, Math.max(0, now - last))
      last = now
      if (document.hidden) {
        frame = requestAnimationFrame(tick)
        return
      }

      const layer = layerRef.current
      const video = layer?.querySelector<HTMLVideoElement>('video') ?? null
      let progress = 0

      if (
        slide.type === 'video' &&
        video &&
        !video.error &&
        Number.isFinite(video.duration) &&
        video.duration > 0
      ) {
        progress = Math.min(1, video.currentTime / video.duration)
      } else {
        elapsedRef.current += delta
        const fallback = slide.type === 'video' ? 12_000 : isLast ? 8_000 : 5_200
        const duration = slide.durationMs ?? fallback
        progress = Math.min(1, elapsedRef.current / duration)
      }

      setFill(slideIndex, progress)

      if (progress >= 1) {
        actionsRef.current.advance()
        return
      }
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [open, paused, activeSlide, slideIndex, slides.length, setFill])

  // Preload neighbouring slides + stories so taps/swipes feel instant.
  React.useEffect(() => {
    if (!open || !story) return
    const urls = new Set<string>()
    const collect = (item?: StorySlide | null) => {
      if (!item) return
      if (item.type === 'image') urls.add(item.src)
      else if (item.poster) urls.add(item.poster)
    }
    collect(slides[slideIndex + 1])
    collect(slides[slideIndex - 1])
    collect(stories[storyIndex + 1]?.slides[0])
    collect(stories[storyIndex - 1]?.slides[0])
    for (const url of urls) {
      const img = new Image()
      img.src = url
    }
  }, [open, stories, story, slides, storyIndex, slideIndex])

  // Keyboard: ←/→ move through slides (crossing stories at edges), ↑/↓ jump stories.
  React.useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault()
        event.stopPropagation()
        actionsRef.current.advance()
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        event.stopPropagation()
        actionsRef.current.rewind()
      } else if (event.key === 'ArrowDown' || event.key === 'PageDown') {
        event.preventDefault()
        event.stopPropagation()
        actionsRef.current.goNextStory()
      } else if (event.key === 'ArrowUp' || event.key === 'PageUp') {
        event.preventDefault()
        event.stopPropagation()
        actionsRef.current.goPrevStory()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open])

  const onFramePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = latestRef.current
    if (!state.open || transitioningRef.current || gestureRef.current) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.isPrimary === false) return
    const target = event.target as Element | null
    if (target?.closest('a, button, [data-st-no-gesture]')) return
    const frame = frameRef.current
    if (!frame) return

    const rect = frame.getBoundingClientRect()
    const gesture: Gesture = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      startT: performance.now(),
      lastX: event.clientX,
      lastT: performance.now(),
      vx: 0,
      axis: 'pending',
      frameWidth: rect.width,
      frameLeft: rect.left,
    }
    gestureRef.current = gesture
    setPaused(true)

    const removeListeners = () => {
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onCancel, true)
      endGestureListenersRef.current = null
    }

    const onMove = (ev: PointerEvent) => {
      const g = gestureRef.current
      if (!g || ev.pointerId !== g.pointerId) return
      const now = performance.now()
      const dx = ev.clientX - g.startX
      const dy = ev.clientY - g.startY
      const stepDx = ev.clientX - g.lastX
      const stepDt = now - g.lastT
      if (stepDt > 0) {
        const inst = Math.max(-3, Math.min(3, stepDx / stepDt))
        g.vx = g.vx * 0.4 + inst * 0.6
        g.lastX = ev.clientX
        g.lastT = now
      }

      if (g.axis === 'pending') {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return
        if (Math.abs(dx) >= Math.abs(dy) * 1.1) {
          g.axis = 'horizontal'
          frame.classList.add('is-dragging')
        } else {
          // Vertical movement belongs to Ramka's pull-to-dismiss gesture.
          g.axis = 'vertical'
          return
        }
      }
      if (g.axis !== 'horizontal') return

      const current = latestRef.current
      const atFirst = current.storyIndex <= 0
      let offset = dx
      if (atFirst && dx > 0) offset = Math.min(64, dx * 0.28)

      const layer = layerRef.current
      if (layer) {
        layer.style.transition = 'none'
        layer.style.transform = `translate3d(${offset}px, 0, 0)`
        const fade = Math.min(0.45, (Math.abs(dx) / Math.max(1, g.frameWidth)) * 0.45)
        layer.style.opacity = String(1 - fade)
      }
      if (ev.cancelable) ev.preventDefault()
    }

    const finish = (ev: PointerEvent, cancelled: boolean) => {
      const g = gestureRef.current
      if (!g || ev.pointerId !== g.pointerId) return
      removeListeners()
      gestureRef.current = null
      frame.classList.remove('is-dragging')

      if (g.axis === 'vertical') {
        setPaused(false)
        return
      }

      if (cancelled) {
        if (g.axis === 'horizontal') resetLayerPosition(true)
        setPaused(false)
        return
      }

      if (g.axis === 'horizontal') {
        const dx = ev.clientX - g.startX
        const dt = Math.max(1, performance.now() - g.startT)
        const velocity = g.vx || dx / dt
        const threshold = Math.max(SWIPE_MIN_PX, g.frameWidth * SWIPE_RATIO)
        const goNext = dx < 0 && (Math.abs(dx) >= threshold || velocity <= -SWIPE_VELOCITY)
        const goPrev = dx > 0 && (dx >= threshold || velocity >= SWIPE_VELOCITY)
        const current = latestRef.current

        if (goNext) {
          if (current.storyIndex < current.stories.length - 1) {
            actionsRef.current.goToStory(current.storyIndex + 1, 'next')
          } else {
            resetLayerPosition(true)
            actionsRef.current.closeViewer()
          }
          return
        }
        if (goPrev) {
          if (current.storyIndex > 0) {
            actionsRef.current.goToStory(current.storyIndex - 1, 'prev')
          } else {
            resetLayerPosition(true)
            setPaused(false)
          }
          return
        }
        resetLayerPosition(true)
        setPaused(false)
        return
      }

      const heldMs = performance.now() - g.startT
      const moved = Math.abs(ev.clientX - g.startX) > 6 || Math.abs(ev.clientY - g.startY) > 6
      if (moved || heldMs >= TAP_HOLD_MS) {
        // Long press / hold = pause while pressed, resume from the same spot on release.
        setPaused(false)
        return
      }

      const localX = ev.clientX - g.frameLeft
      const zone = g.frameWidth > 0 ? localX / g.frameWidth : 1
      setPaused(false)
      if (zone < 0.32) actionsRef.current.rewind()
      else actionsRef.current.advance()
    }

    const onUp = (ev: PointerEvent) => finish(ev, false)
    const onCancel = (ev: PointerEvent) => finish(ev, true)

    window.addEventListener('pointermove', onMove, { capture: true, passive: false })
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onCancel, true)
    endGestureListenersRef.current = removeListeners
  }

  return (
    <RamkaLightbox.Root
      open={open}
      onOpenChange={handleOpenChange}
      viewTransition={false}
      finalFocus={() => {
        const target = lastFocusRef.current
        return target && target.isConnected ? target : false
      }}
    >
      <RamkaLightbox.Portal className="st-portal">
        <RamkaLightbox.Backdrop className="st-backdrop" />
        <RamkaLightbox.Content
          className="st-content"
          aria-label={story ? `Stories: ${story.title}` : 'Stories'}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeViewer()
          }}
        >
          {stories.length > 1 ? (
            <button
              type="button"
              className="st-nav st-nav-prev"
              aria-label="Previous story"
              disabled={storyIndex <= 0}
              onClick={goPrevStory}
            >
              <PrevIcon />
            </button>
          ) : null}

          <RamkaLightbox.Stage className="st-stage">
            {({ morphRef }) => (
            <div
              className="st-frame"
              ref={(node) => {
                frameRef.current = node
                morphRef(node)
              }}
              onPointerDown={onFramePointerDown}
              onDragStart={(event) => event.preventDefault()}
            >
              {story && activeSlide ? (
                <div className="st-story" key={story.id} ref={layerRef}>
                  <div className={`st-card st-card-${activeSlide.fit}`} key={activeSlide.id}>
                    <SlideMedia slide={activeSlide} open={open} paused={paused} />
                  </div>

                  <div className="st-hud">
                    <div className="st-top">
                      <div className="st-progress" aria-hidden="true">
                        {slides.map((slide, index) => (
                          <span
                            key={slide.id}
                            className={`st-progress-seg ${
                              index < slideIndex
                                ? 'is-past'
                                : index === slideIndex
                                  ? 'is-current'
                                  : ''
                            }`}
                          >
                            <span
                              className="st-progress-fill"
                              ref={(node) => {
                                progressRefs.current[index] = node
                              }}
                            />
                          </span>
                        ))}
                      </div>
                      <div className="st-meta">
                        <span
                          className="st-avatar"
                          style={
                            {
                              '--st-av-bg': story.colors.bgLight,
                              '--st-av-icon': story.colors.iconLight,
                              '--st-av-bg-dark': story.colors.bgDark,
                              '--st-av-icon-dark': story.colors.iconDark,
                            } as React.CSSProperties
                          }
                          aria-hidden="true"
                        >
                          <svg
                            viewBox={`${story.icon.left} ${story.icon.top} ${story.icon.width} ${story.icon.height}`}
                            dangerouslySetInnerHTML={{ __html: story.icon.body }}
                          />
                        </span>
                        <span className="st-meta-text">
                          <span className="st-meta-name">sadman.ca</span>
                          <span className="st-meta-sub">{story.title}</span>
                        </span>
                        <span
                          className="st-story-pos"
                          aria-label={`Story ${storyIndex + 1} of ${stories.length}`}
                        >
                          {storyIndex + 1}/{stories.length}
                        </span>
                        <RamkaLightbox.Close className="st-close" aria-label="Close story">
                          <CloseIcon />
                        </RamkaLightbox.Close>
                      </div>
                    </div>

                    <div className="st-bottom">
                      <div className="st-bottom-meta">
                        <span className="st-kicker" title={`${story.tag} · ${story.settings}`}>
                          {story.tag}
                        </span>
                        <span className="st-slide-count">
                          {slideIndex + 1} / {slides.length}
                        </span>
                      </div>
                      <p className="st-caption" aria-live="polite">
                        {activeSlide.caption}
                      </p>
                      {isLastSlide ? (
                        <a
                          className="st-cta"
                          href={story.postUrl}
                          data-astro-prefetch="false"
                          onPointerDown={(event) => event.stopPropagation()}
                        >
                          <span>Read the full post</span>
                          <ArrowIcon />
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
            )}
          </RamkaLightbox.Stage>

          {stories.length > 1 ? (
            <button
              type="button"
              className="st-nav st-nav-next"
              aria-label={storyIndex >= stories.length - 1 ? 'Finish stories' : 'Next story'}
              onClick={goNextStory}
            >
              <NextIcon />
            </button>
          ) : null}
        </RamkaLightbox.Content>
      </RamkaLightbox.Portal>
    </RamkaLightbox.Root>
  )
}

function handleReady(next: ViewerController) {
  controller = next
  if (pendingOpen) {
    const payload = pendingOpen
    pendingOpen = null
    next.open(payload)
  }
}

export function openStoriesViewer(
  storyId: string,
  stories: PublicStory[],
  callbacks: StoriesCallbacks = {},
  trigger?: HTMLElement | null,
) {
  const payload: OpenPayload = { storyId, stories, callbacks, trigger }
  if (controller) {
    controller.open(payload)
    return
  }
  pendingOpen = payload
  if (!reactHost) {
    reactHost = document.createElement('div')
    reactHost.id = 'stories-viewer-root'
    document.body.append(reactHost)
    reactRoot = createRoot(reactHost)
    reactRoot.render(<StoriesApp onReady={handleReady} />)
  }
}

export function closeStoriesViewer() {
  pendingOpen = null
  controller?.close()
}

export function destroyStoriesViewer() {
  pendingOpen = null
  controller = null
  try {
    reactRoot?.unmount()
  } catch {}
  reactRoot = null
  reactHost?.remove()
  reactHost = null
  // Make sure the dialog/scroll-lock class never survives an interrupted close.
  document.documentElement.classList.remove('st-open')
}
