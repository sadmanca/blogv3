import * as React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import * as RamkaLightbox from '@ramka/react/lightbox'
import type { PublicStory, StorySlide } from '@/lib/story-types'

export interface StoriesCallbacks {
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

function StoryVideo({
  slide,
  active,
  open,
  paused,
}: {
  slide: StorySlide
  active: boolean
  open: boolean
  paused: boolean
}) {
  const videoRef = React.useRef<HTMLVideoElement>(null)

  React.useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (active && open && !paused) {
      const playPromise = video.play()
      if (playPromise) playPromise.catch(() => {})
    } else {
      video.pause()
      if (!active) {
        try {
          video.currentTime = 0
        } catch {}
      }
    }
  }, [active, open, paused])

  return (
    <video
      ref={videoRef}
      className={`st-video ${slide.fit === 'contain' ? 'is-contain' : 'is-cover'}`}
      src={slide.src}
      poster={slide.poster}
      muted
      playsInline
      preload={active ? 'auto' : 'metadata'}
      aria-label={slide.alt}
      draggable={false}
    />
  )
}

function StoryDeck({
  story,
  slides,
  value,
  setValue,
  open,
  onRequestClose,
}: {
  story: PublicStory
  slides: StorySlide[]
  value: string | undefined
  setValue: (value: string) => void
  open: boolean
  onRequestClose: () => void
}) {
  const frameRef = React.useRef<HTMLDivElement>(null)
  const segmentRefs = React.useRef<(HTMLSpanElement | null)[]>([])
  const elapsedRef = React.useRef(0)
  const [paused, setPaused] = React.useState(false)

  const activeIndex = Math.max(
    0,
    slides.findIndex((slide) => slide.id === value),
  )
  const activeSlide = slides[activeIndex] ?? slides[0]
  const isLast = activeIndex >= slides.length - 1

  const setFill = (index: number, scale: number) => {
    const el = segmentRefs.current[index]
    if (el) el.style.transform = `scaleX(${Math.max(0, Math.min(1, scale))})`
  }

  // Reset progress whenever the active slide (or story) changes.
  React.useEffect(() => {
    elapsedRef.current = 0
    segmentRefs.current.forEach((_, index) => {
      setFill(index, index < activeIndex ? 1 : 0)
    })
  }, [story.id, activeIndex])

  // Pause while the pointer is held on the story (except on links/buttons).
  React.useEffect(() => {
    if (!paused) return
    const resume = () => setPaused(false)
    window.addEventListener('pointerup', resume, { once: true })
    window.addEventListener('pointercancel', resume, { once: true })
    return () => {
      window.removeEventListener('pointerup', resume)
      window.removeEventListener('pointercancel', resume)
    }
  }, [paused])

  // Auto-advance timer + progress bar animation.
  React.useEffect(() => {
    if (!open || !activeSlide || paused) return
    let cancelled = false
    let frame = 0
    let last = performance.now()

    const tick = (now: number) => {
      if (cancelled) return
      const delta = Math.min(250, Math.max(0, now - last))
      last = now
      if (document.hidden) {
        frame = requestAnimationFrame(tick)
        return
      }

      const activeEl = frameRef.current?.querySelector<HTMLElement>(
        '[data-ramka-item][data-active]',
      )
      const video = activeEl?.querySelector<HTMLVideoElement>('video')
      let progress = 0

      if (
        activeSlide.type === 'video' &&
        video &&
        !video.error &&
        Number.isFinite(video.duration) &&
        video.duration > 0
      ) {
        progress = Math.min(1, video.currentTime / video.duration)
      } else {
        elapsedRef.current += delta
        const fallbackDuration =
          activeSlide.type === 'video' ? 12_000 : isLast ? 8_000 : 5_200
        const duration = activeSlide.durationMs ?? fallbackDuration
        progress = Math.min(1, elapsedRef.current / duration)
      }

      setFill(activeIndex, progress)

      if (progress >= 1) {
        if (isLast) onRequestClose()
        else setValue(slides[activeIndex + 1].id)
        return
      }
      frame = requestAnimationFrame(tick)
    }

    frame = requestAnimationFrame(tick)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [open, paused, activeSlide, activeIndex, isLast, slides, setValue, onRequestClose])

  if (!activeSlide) return null

  return (
    <div
      className="st-frame"
      ref={frameRef}
      onPointerDown={(event) => {
        const target = event.target as Element | null
        if (target?.closest('a, button')) return
        setPaused(true)
      }}
      onPointerUp={() => setPaused(false)}
      onPointerCancel={() => setPaused(false)}
      onPointerLeave={() => setPaused(false)}
    >
      <RamkaLightbox.Slides
        className="st-slides"
        aria-label={`${story.title} slides`}
        aria-roledescription="carousel"
        preload={1}
      >
        {slides.map((slide, index) => (
          <RamkaLightbox.Slide key={slide.id} className="st-slide">
            <RamkaLightbox.Item
              index={index}
              itemId={slide.id}
              className="st-item"
              aria-roledescription="slide"
              aria-label={`${index + 1} of ${slides.length}`}
            >
              {({ active }) => (
                <RamkaLightbox.Media
                  className={`st-card st-card-${slide.fit}`}
                  width={1080}
                  height={1920}
                >
                  {slide.type === 'video' ? (
                    <>
                      {slide.poster ? (
                        <img
                          className="st-slide-bg"
                          src={slide.poster}
                          alt=""
                          aria-hidden="true"
                          draggable={false}
                        />
                      ) : null}
                      <StoryVideo slide={slide} active={active} open={open} paused={paused} />
                    </>
                  ) : slide.fit === 'contain' ? (
                    <>
                      <img
                        className="st-slide-bg"
                        src={slide.src}
                        alt=""
                        aria-hidden="true"
                        draggable={false}
                      />
                      <img
                        className="st-media-contain"
                        src={slide.src}
                        alt={slide.alt}
                        draggable={false}
                        loading={active ? 'eager' : 'lazy'}
                        decoding="async"
                      />
                    </>
                  ) : (
                    <img
                      className="st-media-cover"
                      src={slide.src}
                      alt={slide.alt}
                      draggable={false}
                      loading={active ? 'eager' : 'lazy'}
                      decoding="async"
                    />
                  )}
                </RamkaLightbox.Media>
              )}
            </RamkaLightbox.Item>
          </RamkaLightbox.Slide>
        ))}
      </RamkaLightbox.Slides>

      <div className="st-hud">
        <div className="st-top">
          <div className="st-progress" aria-hidden="true">
            {slides.map((slide, index) => (
              <span
                key={slide.id}
                className={`st-progress-seg ${index < activeIndex ? 'is-past' : index === activeIndex ? 'is-current' : ''}`}
              >
                <span
                  className="st-progress-fill"
                  ref={(node) => {
                    segmentRefs.current[index] = node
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
              <span className="st-meta-sub">
                {story.tag} · {story.settings}
              </span>
            </span>
            <RamkaLightbox.Close className="st-close" aria-label="Close story">
              <CloseIcon />
            </RamkaLightbox.Close>
          </div>
        </div>

        <div className="st-bottom">
          <div className="st-bottom-meta">
            <span className="st-kicker">{story.tag}</span>
            <span className="st-slide-count">
              {activeIndex + 1} / {slides.length}
            </span>
          </div>
          <p className="st-caption" aria-live="polite">
            {activeSlide.caption}
          </p>
          {isLast ? (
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
  )
}

function StoriesApp({ onReady }: { onReady: (controller: ViewerController) => void }) {
  const [story, setStory] = React.useState<PublicStory | null>(null)
  const [open, setOpen] = React.useState(false)
  const [value, setValue] = React.useState<string | undefined>(undefined)
  const callbacksRef = React.useRef<StoriesCallbacks>({})
  const lastFocusRef = React.useRef<HTMLElement | null>(null)
  const closeNotifiedRef = React.useRef(false)

  React.useEffect(() => {
    const ctrl: ViewerController = {
      open: (payload) => {
        const nextStory = payload.stories.find((item) => item.id === payload.storyId)
        if (!nextStory) return
        callbacksRef.current = payload.callbacks
        lastFocusRef.current =
          payload.trigger ??
          (document.activeElement instanceof HTMLElement ? document.activeElement : null)
        closeNotifiedRef.current = false
        setStory(nextStory)
        setValue(nextStory.slides[0]?.id)
        setOpen(true)
        payload.callbacks.onOpenStory?.(nextStory.id)
      },
      close: () => setOpen(false),
    }
    onReady(ctrl)
  }, [onReady])

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      setOpen(nextOpen)
      if (!nextOpen && !closeNotifiedRef.current) {
        closeNotifiedRef.current = true
        if (story) callbacksRef.current.onCloseStory?.(story.id)
      }
    },
    [story],
  )

  const handleRequestClose = React.useCallback(() => {
    setOpen(false)
    if (!closeNotifiedRef.current) {
      closeNotifiedRef.current = true
      if (story) callbacksRef.current.onCloseStory?.(story.id)
    }
  }, [story])

  const slides = story?.slides ?? []
  const itemIds = React.useMemo(() => slides.map((slide) => slide.id), [slides])

  return (
    <RamkaLightbox.Root
      open={open}
      onOpenChange={handleOpenChange}
      value={value}
      onValueChange={(next) => setValue(next)}
      itemIds={itemIds}
      loop={false}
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
            if (event.target === event.currentTarget) handleOpenChange(false)
          }}
        >
          {slides.length > 1 ? (
            <RamkaLightbox.Previous className="st-nav st-nav-prev" aria-label="Previous slide">
              <PrevIcon />
            </RamkaLightbox.Previous>
          ) : null}
          <RamkaLightbox.Stage className="st-stage">
            {story ? (
              <StoryDeck
                key={story.id}
                story={story}
                slides={slides}
                value={value}
                setValue={setValue}
                open={open}
                onRequestClose={handleRequestClose}
              />
            ) : null}
          </RamkaLightbox.Stage>
          {slides.length > 1 ? (
            <RamkaLightbox.Next className="st-nav st-nav-next" aria-label="Next slide">
              <NextIcon />
            </RamkaLightbox.Next>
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
