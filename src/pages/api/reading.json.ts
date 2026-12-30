import type { APIRoute } from 'astro'
import { getCollection } from 'astro:content'
import { SITE } from '@/consts'

export const prerender = true

const absoluteUrl = (base: string, value: string | null) => {
  if (!value) return null
  return value.startsWith('/') ? `${base}${value}` : value
}

export const GET: APIRoute = async () => {
  const base = SITE.href.replace(/\/$/, '')
  const books = await getCollection('hardcover_read_books')
  books.sort((a, b) => (b.data.readDate ?? '').localeCompare(a.data.readDate ?? ''))

  const rated = books.filter((book) => book.data.rating > 0)
  const pagesRead = books.reduce((sum, book) => sum + (book.data.pages ?? 0), 0)
  const averageRating = rated.length
    ? rated.reduce((sum, book) => sum + book.data.rating, 0) / rated.length
    : 0

  return new Response(
    JSON.stringify(
      {
        site: base,
        generatedAt: new Date().toISOString(),
        profile: {
          hardcover: 'https://hardcover.app/@sadmanca',
          url: `${base}/reading/`,
        },
        stats: {
          booksRead: books.length,
          pagesRead,
          ratedBooks: rated.length,
          averageRating: Math.round(averageRating * 100) / 100,
        },
        books: books.map((book) => ({
          id: book.data.id,
          title: book.data.title,
          author: book.data.author,
          rating: book.data.rating,
          dateRead: book.data.readDate,
          pages: book.data.pages,
          url: book.data.hardcoverUrl,
          cover: absoluteUrl(base, book.data.cover),
          coverLarge: absoluteUrl(base, book.data.coverLarge),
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
