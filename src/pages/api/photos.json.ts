import type { APIRoute } from 'astro'
import { PHOTO_ALBUMS, PHOTOS } from '@/data/photos'
import { SITE } from '@/consts'

export const prerender = true

export const GET: APIRoute = async () => {
  const base = SITE.href.replace(/\/$/, '')
  const absolute = (value?: string | null) => {
    if (!value) return null
    return /^https?:\/\//.test(value) ? value : `${base}${value}`
  }

  return new Response(
    JSON.stringify(
      {
        site: base,
        generatedAt: new Date().toISOString(),
        count: PHOTOS.length,
        albums: PHOTO_ALBUMS,
        photos: PHOTOS.map((photo) => ({
          id: photo.id,
          src: absolute(photo.src),
          width: photo.width,
          height: photo.height,
          alt: photo.alt,
          caption: photo.caption,
          album: photo.album ?? null,
          location: photo.location ?? null,
          date: photo.date ?? null,
          takenAt: photo.takenAt ?? null,
          credit: photo.credit ?? null,
          href: absolute(photo.href),
          linkLabel: photo.linkLabel ?? null,
        })),
      },
      null,
      2,
    ),
    {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      },
    },
  )
}
