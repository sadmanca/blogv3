import type { LightboxImage } from './ramka-lightbox'

type LightboxModule = typeof import('./ramka-lightbox')

let modulePromise: Promise<LightboxModule> | null = null
let loadedModule: LightboxModule | null = null

function loadLightbox(): Promise<LightboxModule> {
  if (!modulePromise) {
    modulePromise = import('./ramka-lightbox').then((mod) => {
      loadedModule = mod
      return mod
    })
  }
  return modulePromise
}

function getGallery(clicked: HTMLImageElement): LightboxImage[] {
  const scope =
    clicked.closest('article') ??
    document.getElementById('page-content') ??
    document

  const images = Array.from(
    scope.querySelectorAll<HTMLImageElement>('img.zoom-image'),
  )

  return images.map((image, index) => {
    const src = image.dataset.zoomSrc || image.currentSrc || image.src
    const width =
      image.naturalWidth ||
      Number(image.getAttribute('width')) ||
      undefined
    const height =
      image.naturalHeight ||
      Number(image.getAttribute('height')) ||
      undefined
    const alt = image.alt || ''

    return {
      id: `zoom-image-${index}`,
      src,
      alt,
      width,
      height,
      caption: alt || undefined,
    }
  })
}

document.addEventListener('click', (event) => {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }

  const target = event.target
  if (!(target instanceof Element)) return

  const image = target.closest<HTMLImageElement>('img.zoom-image')
  if (!image) return

  // Leave linked images to their link behavior.
  if (image.closest('a[href]')) return

  const gallery = getGallery(image)
  if (gallery.length === 0) return

  const scope =
    image.closest('article') ??
    document.getElementById('page-content') ??
    document
  const images = Array.from(
    scope.querySelectorAll<HTMLImageElement>('img.zoom-image'),
  )
  const index = Math.max(0, images.indexOf(image))

  event.preventDefault()

  void loadLightbox()
    .then((mod) => mod.openImageLightbox(gallery, index, image))
    .catch((error) => {
      console.error('Failed to open image lightbox', error)
    })
})

// Warm the lightbox chunk when hovering a zoomable image so the first click
// feels instant.
let warmListenersAttached = false
if (!warmListenersAttached) {
  warmListenersAttached = true
  document.addEventListener(
    'pointerover',
    (event) => {
      const target = event.target
      if (
        target instanceof Element &&
        target.closest('img.zoom-image') &&
        !loadedModule &&
        !modulePromise
      ) {
        void loadLightbox().catch(() => {})
      }
    },
    { passive: true },
  )
}

document.addEventListener('astro:before-preparation', () => {
  loadedModule?.closeLightbox()
})
