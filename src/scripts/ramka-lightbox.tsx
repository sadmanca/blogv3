import * as React from 'react'
import { createRoot, type Root } from 'react-dom/client'
import * as Lightbox from '@ramka/react/lightbox'

export interface LightboxImage {
  id: string
  src: string
  alt: string
  width?: number
  height?: number
  caption?: string
}

interface OpenPayload {
  gallery: LightboxImage[]
  index: number
  trigger: HTMLElement | null
}

interface LightboxController {
  open: (payload: OpenPayload) => void
  close: () => void
}

let reactRoot: Root | null = null
let reactHost: HTMLElement | null = null
let controller: LightboxController | null = null
let pendingOpen: OpenPayload | null = null

const CloseIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M18 6 6 18M6 6l12 12" />
  </svg>
)

const PlusIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14" />
  </svg>
)

const MinusIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M5 12h14" />
  </svg>
)

const ChevronLeftIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m15 18-6-6 6-6" />
  </svg>
)

const ChevronRightIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m9 18 6-6-6-6" />
  </svg>
)

function ImageLightboxApp({ onReady }: { onReady: (c: LightboxController | null) => void }) {
  const [gallery, setGallery] = React.useState<LightboxImage[]>([])
  const [open, setOpen] = React.useState(false)
  const [value, setValue] = React.useState<string | undefined>(undefined)
  const triggerRef = React.useRef<HTMLElement | null>(null)

  React.useEffect(() => {
    const ctrl: LightboxController = {
      open: (payload) => {
        triggerRef.current = payload.trigger
        setGallery(payload.gallery)
        setValue(payload.gallery[payload.index]?.id ?? payload.gallery[0]?.id)
        setOpen(true)
      },
      close: () => setOpen(false),
    }
    onReady(ctrl)
    return () => onReady(null)
  }, [onReady])

  const itemIds = React.useMemo(() => gallery.map((image) => image.id), [gallery])

  return (
    <Lightbox.Root
      open={open}
      onOpenChange={(next) => setOpen(next)}
      value={value}
      onValueChange={(next) => setValue(next)}
      itemIds={itemIds}
      loop={gallery.length > 1}
      viewTransition={false}
      finalFocus={() =>
        triggerRef.current && triggerRef.current.isConnected
          ? triggerRef.current
          : false
      }
    >
      <Lightbox.Portal container={null}>
        <Lightbox.Backdrop className="ramka-backdrop" />
        <Lightbox.Content
          className="ramka-content"
          aria-label="Image viewer"
        >
          <Lightbox.Slides
            className="ramka-slides"
            aria-label="Images"
            aria-roledescription="carousel"
            preload={1}
          >
            {gallery.map((image, index) => (
              <Lightbox.Slide key={image.id} className="ramka-slide">
                <Lightbox.Item
                  index={index}
                  itemId={image.id}
                  caption={image.caption}
                  className="ramka-item"
                >
                  <Lightbox.Zoom className="ramka-zoom">
                    <Lightbox.Media
                      className="ramka-media"
                      width={image.width}
                      height={image.height}
                    >
                      <img
                        className="ramka-image"
                        src={image.src}
                        alt={image.alt}
                        draggable={false}
                      />
                    </Lightbox.Media>
                  </Lightbox.Zoom>
                </Lightbox.Item>
              </Lightbox.Slide>
            ))}
          </Lightbox.Slides>

          <div className="ramka-chrome">
            <Lightbox.Counter className="ramka-counter" />
            <div className="ramka-actions">
              <Lightbox.ZoomOut aria-label="Zoom out" className="ramka-btn">
                <MinusIcon />
              </Lightbox.ZoomOut>
              <Lightbox.ZoomIn aria-label="Zoom in" className="ramka-btn">
                <PlusIcon />
              </Lightbox.ZoomIn>
              <Lightbox.Close
                aria-label="Close image viewer"
                className="ramka-btn"
              >
                <CloseIcon />
              </Lightbox.Close>
            </div>
          </div>

          <Lightbox.Previous
            aria-label="Previous image"
            className="ramka-nav ramka-nav-prev"
          >
            <ChevronLeftIcon />
          </Lightbox.Previous>
          <Lightbox.Next
            aria-label="Next image"
            className="ramka-nav ramka-nav-next"
          >
            <ChevronRightIcon />
          </Lightbox.Next>

          <Lightbox.Caption className="ramka-caption" />
        </Lightbox.Content>
      </Lightbox.Portal>
    </Lightbox.Root>
  )
}

function handleReady(next: LightboxController | null) {
  controller = next
  if (next && pendingOpen) {
    const payload = pendingOpen
    pendingOpen = null
    next.open(payload)
  }
}

export function openImageLightbox(
  gallery: LightboxImage[],
  index: number,
  trigger: HTMLElement | null = null,
) {
  const payload: OpenPayload = { gallery, index, trigger }

  if (controller) {
    controller.open(payload)
    return
  }

  const host = document.getElementById('ramka-lightbox-root')
  if (!host) return

  pendingOpen = payload
  if (!reactRoot || reactHost !== host) {
    reactRoot?.unmount()
    reactRoot = createRoot(host)
    reactHost = host
    reactRoot.render(<ImageLightboxApp onReady={handleReady} />)
  }
}

export function closeLightbox() {
  pendingOpen = null
  controller?.close()
}
