import * as React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import * as RamkaLightbox from '@ramka/react/lightbox'
import type { PhotoItem } from '@/lib/photo-types'

export interface PhotosCallbacks {
  /** Fired when a photo opens/changes (id) or the viewer closes (null). */
  onPhotoChange?: (id: string | null) => void
}

interface OpenPayload {
  photoId: string
  photos: PhotoItem[]
  callbacks: PhotosCallbacks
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

const ZoomInIcon = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.6-3.6M8 11h6M11 8v6" />
  </svg>
)

const ZoomOutIcon = () => (
  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.6-3.6M8 11h6" />
  </svg>
)

const ArrowIcon = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 17 17 7M7 7h10v10" />
  </svg>
)

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M7 4.5v15l12-7.5-12-7.5Z" />
  </svg>
)

const PauseIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
    <rect x="6" y="4.5" width="4" height="15" rx="1" />
    <rect x="14" y="4.5" width="4" height="15" rx="1" />
  </svg>
)

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
    <polyline points="16 6 12 2 8 6" />
    <line x1="12" x2="12" y1="2" y2="15" />
  </svg>
)

const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" x2="12" y1="15" y2="3" />
  </svg>
)

function PhotosApp({ onReady }: { onReady: (controller: ViewerController) => void }) {
  const [photos, setPhotos] = React.useState<PhotoItem[]>([])
  const [open, setOpen] = React.useState(false)
  const [value, setValue] = React.useState<string | undefined>(undefined)
  const [playing, setPlaying] = React.useState(false)
  const [shareCopied, setShareCopied] = React.useState(false)

  const callbacksRef = React.useRef<PhotosCallbacks>({})
  const lastFocusRef = React.useRef<HTMLElement | null>(null)
  const closeNotifiedRef = React.useRef(false)
  const pointerDownRef = React.useRef<{ x: number; y: number; ignored: boolean } | null>(null)

  React.useEffect(() => {
    const ctrl: ViewerController = {
      open: (payload) => {
        if (!payload.photos.some((photo) => photo.id === payload.photoId)) return
        callbacksRef.current = payload.callbacks
        lastFocusRef.current =
          payload.trigger ??
          (document.activeElement instanceof HTMLElement ? document.activeElement : null)
        closeNotifiedRef.current = false
        setPlaying(false)
        setShareCopied(false)
        setPhotos(payload.photos)
        setValue(payload.photoId)
        setOpen(true)
      },
      close: () => setOpen(false),
    }
    onReady(ctrl)
  }, [onReady])

  const closeViewer = React.useCallback(() => {
    setPlaying(false)
    setShareCopied(false)
    setOpen(false)
    if (!closeNotifiedRef.current) {
      closeNotifiedRef.current = true
      callbacksRef.current.onPhotoChange?.(null)
    }
  }, [])

  const handleOpenChange = React.useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) setOpen(true)
      else closeViewer()
    },
    [closeViewer],
  )

  React.useEffect(() => {
    if (open && value) callbacksRef.current.onPhotoChange?.(value)
  }, [open, value])

  // Gallery keyboard navigation regardless of which chrome button has focus.
  // When zoomed, let Ramka handle arrows for panning instead.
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
      const content = document.querySelector('.ph-content')
      if (content?.hasAttribute('data-zoomed')) return
      const navigate = (delta: number | 'start' | 'end') => {
        if (photos.length === 0) return
        const current = Math.max(
          0,
          photos.findIndex((photo) => photo.id === value),
        )
        let next = current
        if (delta === 'start') next = 0
        else if (delta === 'end') next = photos.length - 1
        else next = (current + delta + photos.length) % photos.length
        const targetPhoto = photos[next]
        if (targetPhoto && targetPhoto.id !== value) setValue(targetPhoto.id)
      }
      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault()
        event.stopPropagation()
        navigate(1)
      } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault()
        event.stopPropagation()
        navigate(-1)
      } else if (event.key === 'Home') {
        event.preventDefault()
        event.stopPropagation()
        navigate('start')
      } else if (event.key === 'End') {
        event.preventDefault()
        event.stopPropagation()
        navigate('end')
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open, photos, value])

  const itemIds = React.useMemo(() => photos.map((photo) => photo.id), [photos])
  const activeIndex = Math.max(
    0,
    photos.findIndex((photo) => photo.id === value),
  )
  const activePhoto = photos[activeIndex] ?? null

  // Slideshow: advance every 4.5s while playing (paused when the tab is hidden or zoomed).
  React.useEffect(() => {
    if (!open || !playing || photos.length < 2) return
    const timer = window.setInterval(() => {
      if (document.hidden) return
      const content = document.querySelector('.ph-content')
      if (content?.hasAttribute('data-zoomed')) return
      const current = Math.max(
        0,
        photos.findIndex((photo) => photo.id === value),
      )
      const next = photos[(current + 1) % photos.length]
      if (next) setValue(next.id)
    }, 4500)
    return () => window.clearInterval(timer)
  }, [open, playing, photos, value])

  React.useEffect(() => {
    if (!shareCopied) return
    const timer = window.setTimeout(() => setShareCopied(false), 1800)
    return () => window.clearTimeout(timer)
  }, [shareCopied])

  // Keep the active filmstrip thumbnail in view as photos change.
  React.useEffect(() => {
    if (!open) return
    const thumb = document.querySelector<HTMLElement>('.ph-filmstrip [data-active]')
    if (!thumb) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    thumb.scrollIntoView({
      inline: 'center',
      block: 'nearest',
      behavior: reduced ? 'auto' : 'smooth',
    })
  }, [open, value])

  const sharePhoto = React.useCallback(async () => {
    if (!activePhoto) return
    const url = `${location.origin}/photos/?p=${encodeURIComponent(activePhoto.id)}`
    const shareData = {
      title: `${activePhoto.caption} — sadman.ca/photos`,
      text: activePhoto.caption,
      url,
    }
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share(shareData)
        return
      }
    } catch (error) {
      if ((error as DOMException | undefined)?.name === 'AbortError') return
    }
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      try {
        const area = document.createElement('textarea')
        area.value = url
        area.setAttribute('readonly', '')
        area.style.position = 'fixed'
        area.style.opacity = '0'
        document.body.append(area)
        area.select()
        document.execCommand('copy')
        area.remove()
      } catch {
        return
      }
    }
    setShareCopied(true)
  }, [activePhoto])

  const onContentPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as Element | null
    const ignored = Boolean(
      target?.closest(
        '.ph-topbar, .ph-bottombar, .ph-nav, a, button, img, [data-ramka-zoom]',
      ),
    )
    pointerDownRef.current = { x: event.clientX, y: event.clientY, ignored }
  }

  const onContentPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const down = pointerDownRef.current
    pointerDownRef.current = null
    if (!down || down.ignored || !open) return
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 8) return
    const target = event.target as Element | null
    if (!target) return
    if (
      target.closest(
        '.ph-topbar, .ph-bottombar, .ph-nav, a, button, img, [data-ramka-zoom]',
      )
    ) {
      return
    }
    closeViewer()
  }

  return (
    <RamkaLightbox.Root
      open={open}
      onOpenChange={handleOpenChange}
      value={value}
      onValueChange={(next) => setValue(next)}
      itemIds={itemIds}
      loop
      viewTransition={false}
      finalFocus={() => {
        const target = lastFocusRef.current
        return target && target.isConnected ? target : false
      }}
    >
      <RamkaLightbox.Portal className="ph-portal">
        <RamkaLightbox.Backdrop className="ph-backdrop" />
        <RamkaLightbox.Content
          className="ph-content"
          aria-label="Photo gallery"
          onPointerDown={onContentPointerDown}
          onPointerUp={onContentPointerUp}
        >
          {photos.length > 1 ? (
            <RamkaLightbox.Previous className="ph-nav ph-nav-prev" aria-label="Previous photo">
              <PrevIcon />
            </RamkaLightbox.Previous>
          ) : null}

          <RamkaLightbox.Stage className="ph-stage">
            <RamkaLightbox.Slides
              className="ph-slides"
              aria-label="Photos"
              aria-roledescription="carousel"
              preload={1}
            >
              {photos.map((photo, index) => (
                <RamkaLightbox.Slide key={photo.id} className="ph-slide">
                  <RamkaLightbox.Item
                    index={index}
                    itemId={photo.id}
                    className="ph-item"
                    aria-roledescription="slide"
                    aria-label={`${index + 1} of ${photos.length}`}
                  >
                    <RamkaLightbox.Zoom className="ph-zoom" maxZoom={5}>
                      <RamkaLightbox.Media
                        className="ph-media"
                        width={photo.width}
                        height={photo.height}
                      >
                        <img
                          className="ph-img"
                          src={photo.src}
                          alt={photo.alt}
                          width={photo.width}
                          height={photo.height}
                          draggable={false}
                          decoding="async"
                        />
                      </RamkaLightbox.Media>
                    </RamkaLightbox.Zoom>
                  </RamkaLightbox.Item>
                </RamkaLightbox.Slide>
              ))}
            </RamkaLightbox.Slides>
          </RamkaLightbox.Stage>

          {photos.length > 1 ? (
            <RamkaLightbox.Next className="ph-nav ph-nav-next" aria-label="Next photo">
              <NextIcon />
            </RamkaLightbox.Next>
          ) : null}

          <div className="ph-topbar">
            <div className="ph-brand">
              <span className="ph-brand-dot" aria-hidden="true" />
              <span className="ph-brand-name">sadman.ca</span>
              <span className="ph-brand-sep" aria-hidden="true">
                /
              </span>
              <span className="ph-brand-sub">Photos</span>
            </div>
            <div className="ph-tools">
              {photos.length > 1 ? (
                <button
                  type="button"
                  className="ph-icon-btn"
                  data-ph-slideshow
                  aria-label={playing ? 'Pause slideshow' : 'Start slideshow'}
                  aria-pressed={playing}
                  title={playing ? 'Pause slideshow' : 'Start slideshow'}
                  onClick={() => setPlaying((current) => !current)}
                >
                  {playing ? <PauseIcon /> : <PlayIcon />}
                </button>
              ) : null}
              {activePhoto ? (
                <>
                  <button
                    type="button"
                    className={shareCopied ? 'ph-icon-btn is-copied' : 'ph-icon-btn'}
                    data-ph-share
                    aria-label={shareCopied ? 'Link copied' : 'Share photo'}
                    title={shareCopied ? 'Link copied!' : 'Share photo'}
                    onClick={() => {
                      void sharePhoto()
                    }}
                  >
                    <ShareIcon />
                  </button>
                  <a
                    className="ph-icon-btn"
                    data-ph-download
                    href={activePhoto.src}
                    download={`sadman-${activePhoto.id}.${activePhoto.src.split('.').pop()?.split('?')[0] ?? 'jpg'}`}
                    aria-label="Download photo"
                    title="Download photo"
                  >
                    <DownloadIcon />
                  </a>
                </>
              ) : null}
              <RamkaLightbox.ZoomOut className="ph-icon-btn" aria-label="Zoom out">
                <ZoomOutIcon />
              </RamkaLightbox.ZoomOut>
              <RamkaLightbox.ZoomIn className="ph-icon-btn" aria-label="Zoom in">
                <ZoomInIcon />
              </RamkaLightbox.ZoomIn>
              <span className="ph-counter" aria-live="polite">
                {activeIndex + 1} / {photos.length}
              </span>
              <RamkaLightbox.Close className="ph-icon-btn ph-close" aria-label="Close photos">
                <CloseIcon />
              </RamkaLightbox.Close>
              <span className="sr-only" aria-live="polite">
                {shareCopied ? 'Photo link copied to clipboard' : ''}
              </span>
            </div>
          </div>

          {activePhoto ? (
            <div className="ph-bottombar">
              {photos.length > 1 ? (
                <RamkaLightbox.ThumbnailGroup
                  className="ph-filmstrip"
                  aria-label="Photo thumbnails"
                >
                  {photos.map((photo, index) => (
                    <RamkaLightbox.Thumbnail
                      key={photo.id}
                      index={index}
                      className="ph-thumb"
                      aria-label={`View photo ${index + 1}: ${photo.caption}`}
                    >
                      <img src={photo.src} alt="" draggable={false} loading="lazy" decoding="async" />
                    </RamkaLightbox.Thumbnail>
                  ))}
                </RamkaLightbox.ThumbnailGroup>
              ) : null}
              <p className="ph-caption">{activePhoto.caption}</p>
              {activePhoto.location || activePhoto.date || activePhoto.credit ? (
                <div className="ph-meta">
                  {activePhoto.location ? (
                    <span className="ph-meta-item">{activePhoto.location}</span>
                  ) : null}
                  {activePhoto.date ? (
                    <span className="ph-meta-item">{activePhoto.date}</span>
                  ) : null}
                  {activePhoto.credit ? (
                    <span className="ph-meta-item ph-credit">{activePhoto.credit}</span>
                  ) : null}
                </div>
              ) : null}
              {activePhoto.href ? (
                <a
                  className="ph-post-link"
                  href={activePhoto.href}
                  data-astro-prefetch="false"
                >
                  <span>{activePhoto.linkLabel ?? 'Read the post'}</span>
                  <ArrowIcon />
                </a>
              ) : null}
            </div>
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

export function openPhotosViewer(
  photoId: string,
  photos: PhotoItem[],
  callbacks: PhotosCallbacks = {},
  trigger?: HTMLElement | null,
) {
  const payload: OpenPayload = { photoId, photos, callbacks, trigger }
  if (controller) {
    controller.open(payload)
    return
  }
  pendingOpen = payload
  if (!reactHost) {
    reactHost = document.createElement('div')
    reactHost.id = 'photos-viewer-root'
    document.body.append(reactHost)
    reactRoot = createRoot(reactHost)
    reactRoot.render(<PhotosApp onReady={handleReady} />)
  }
}

export function closePhotosViewer() {
  pendingOpen = null
  controller?.close()
}

export function destroyPhotosViewer() {
  pendingOpen = null
  controller = null
  try {
    reactRoot?.unmount()
  } catch {}
  reactRoot = null
  reactHost?.remove()
  reactHost = null
}
