import type { APIRoute } from 'astro'
import { getCollection } from 'astro:content'
import { SITE } from '@/consts'

export const prerender = true

export const GET: APIRoute = async () => {
  const base = SITE.href.replace(/\/$/, '')
  const [movies, shows] = await Promise.all([
    getCollection('trakt_watched_movies'),
    getCollection('trakt_watched_shows'),
  ])

  type TraktItem = {
    data: {
      id: string
      title: string
      year: number
      rating: number
      last_watched_at: string
      poster: string | null
      imdb: string
    }
  }
  const mapItem = (type: 'movie' | 'show') => (item: TraktItem) => ({
    id: item.data.id,
    type,
    title: item.data.title,
    year: item.data.year,
    rating: item.data.rating,
    lastWatchedAt: item.data.last_watched_at,
    imdb: item.data.imdb,
    imdbUrl: `https://www.imdb.com/title/${item.data.imdb}/`,
    poster: item.data.poster,
  })

  const all = [...movies.map(mapItem('movie')), ...shows.map(mapItem('show'))]
  const rated = all.filter((item) => item.rating > 0)
  const averageRating = rated.length
    ? rated.reduce((sum, item) => sum + item.rating, 0) / rated.length
    : 0

  return new Response(
    JSON.stringify(
      {
        site: base,
        generatedAt: new Date().toISOString(),
        profile: {
          trakt: 'https://trakt.tv/users/sadmanca',
          url: `${base}/watching/`,
        },
        stats: {
          movies: movies.length,
          shows: shows.length,
          rated: rated.length,
          averageRating: Math.round(averageRating * 100) / 100,
        },
        movies: movies
          .map(mapItem('movie'))
          .sort((a, b) => b.lastWatchedAt.localeCompare(a.lastWatchedAt)),
        shows: shows
          .map(mapItem('show'))
          .sort((a, b) => b.lastWatchedAt.localeCompare(a.lastWatchedAt)),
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
