import type { StoryDefinition } from '@/lib/story-types'

/**
 * Curated Instagram-style story highlights rendered with Ramka.
 * Image/video paths point at committed assets in public/stories or
 * public/blog (videos/posters live under /stories to keep the originals
 * untouched). Add a new story by appending an entry here.
 */
export const STORIES: StoryDefinition[] = [
  {
    id: 'books-2025',
    title: 'What I read in 2025',
    shortTitle: '2025 in books',
    tag: 'Books',
    settings: '2025 reading list',
    postId: 'what-i-read-in-2025',
    description: '15 books, 11 of them Slough House, and two 5-star favourites.',
    slides: [
      {
        image: '/goodreads-covers-large/83745917.webp',
        alt: 'Spook Street by Mick Herron book cover',
        caption: '15 books in 2025 — and 11 of them were Slough House. 5★ for Spook Street, the series at its best.',
        fit: 'cover',
      },
      {
        image: '/goodreads-covers-large/43798285.webp',
        alt: 'The Institute by Stephen King book cover',
        caption: '5★ · The Institute by Stephen King. The other perfect score of the year.',
        fit: 'cover',
      },
      {
        image: '/goodreads-covers-large/59336857.webp',
        alt: 'Real Tigers by Mick Herron book cover',
        caption: '4★ · Real Tigers (Slough House #3) — slow horses, sharp writing.',
        fit: 'cover',
      },
      {
        image: '/goodreads-covers-large/123229152.webp',
        alt: 'Joe Country by Mick Herron book cover',
        caption: '4★ · Joe Country (Slough House #6) — February was a very Slough House month.',
        fit: 'cover',
      },
      {
        image: '/goodreads-covers-large/32758901.webp',
        alt: 'All Systems Red by Martha Wells book cover',
        caption: '3★ · All Systems Red — finally met Murderbot.',
        fit: 'cover',
      },
      {
        image: '/goodreads-covers-large/20518872.webp',
        alt: 'The Three-Body Problem by Liu Cixin book cover',
        caption: '2★ · The Three-Body Problem — ambitious, but not quite for me. On to 2026!',
        fit: 'cover',
      },
    ],
  },
  {
    id: 'watched-2025',
    title: 'What I watched in 2025',
    shortTitle: '2025 on screen',
    tag: 'Watched',
    settings: '2025 favourites',
    postId: 'what-i-watched-in-2025',
    description: 'Andor season 2, comfort shows, and a so-so year for movies.',
    slides: [
      {
        image: '/stories/watched/andor.webp',
        alt: 'Andor poster',
        caption: 'Andor S2 was hands-down one of the most incredible TV experiences I’ve had. A masterpiece of storytelling.',
        fit: 'cover',
      },
      {
        image: '/stories/watched/the-studio.webp',
        alt: 'The Studio poster',
        caption: 'The Studio — went in with no expectations and was pleasantly surprised.',
        fit: 'cover',
      },
      {
        image: '/stories/watched/superman.webp',
        alt: 'Superman poster',
        caption: 'Superman — one of the movies I thoroughly enjoyed this year.',
        fit: 'cover',
      },
      {
        image: '/stories/watched/sinners.webp',
        alt: 'Sinners poster',
        caption: 'Sinners — another 2025 favourite.',
        fit: 'cover',
      },
      {
        image: '/stories/watched/minecraft-movie.webp',
        alt: 'A Minecraft Movie poster',
        caption: 'A Minecraft Movie — yes, really. I only care how much I enjoyed watching it.',
        fit: 'cover',
      },
      {
        image: '/stories/watched/thunderbolts.webp',
        alt: 'Thunderbolts poster',
        caption: 'Thunderbolts* — a fun ride from a so-so year for movies. See the full list in the post!',
        fit: 'cover',
      },
    ],
  },
  {
    id: 'work-study',
    title: 'UofT Work Study dashboard',
    shortTitle: 'Work Study',
    tag: 'UofT',
    settings: 'Job dashboards',
    postId: 'uoft-work-study-jobs-2025-2026',
    description: 'Turning the CLNx work study job board into something actually pleasant to browse.',
    slides: [
      {
        image: '/blog/2024-08-22-work-study-at-uoft/03-clnx-job-page.webp',
        alt: 'CLNx work study job listings page',
        caption: 'The official CLNx job board: functional, but not exactly fun to browse.',
        fit: 'contain',
      },
      {
        image: '/blog/2024-08-22-work-study-at-uoft/04-new-work-study-job-dashboard.webp',
        alt: 'Redesigned UofT work study job postings dashboard',
        caption: 'So I built a better one: searchable, archived work study postings with all the details.',
        fit: 'contain',
      },
      {
        image: '/blog/2024-08-22-work-study-at-uoft/04-zoom-in.webp',
        alt: 'Zoomed-in view of the work study job dashboard',
        caption: 'Zoomed in: every posting, detail, and deadline at a glance. I’ve kept it updated every year since.',
        fit: 'contain',
      },
    ],
  },
  {
    id: 'pey-dashboard',
    title: 'PEY Co-op job dashboard',
    shortTitle: 'PEY dashboard',
    tag: 'UofT',
    settings: '2,000+ PEY postings',
    postId: 'pey-coop-jobs-at-uoft',
    description: 'Scraping two years of UofT PEY Co-op postings and building a dashboard for future students.',
    slides: [
      {
        image: '/blog/2024-05-22-analyzing-pey-postings-part-1/01-pey-landing-page.webp',
        alt: 'UofT PEY Co-op job portal landing page',
        caption: 'Part 1: scraping 2,000+ PEY Co-op job postings before they disappear from the portal.',
        fit: 'contain',
      },
      {
        image: '/blog/2024-05-22-analyzing-pey-postings-part-1/automation.webp',
        alt: 'Automating the PEY portal scraping',
        caption: 'Automating the clicks so future students don’t have to.',
        fit: 'contain',
      },
      {
        video: '/stories/pey-dashboard.mp4',
        poster: '/stories/pey-dashboard-poster.webp',
        alt: 'Screen recording of the UofT PEY Co-op job postings dashboard',
        caption: 'The finished dashboard: companies, postings, and posted dates for 2,000+ jobs.',
        fit: 'contain',
      },
    ],
  },
  {
    id: 'ece496',
    title: 'ECE496 timeline',
    shortTitle: 'ECE496',
    tag: 'UofT',
    settings: 'Capstone year',
    postId: 'ece496-timeline',
    description: 'What the ECE496 capstone design project course is actually like, from info session to the Design Fair.',
    slides: [
      {
        image: '/stories/ece496/fair-1.webp',
        alt: 'Students presenting their capstone projects at the ECE Capstone Design Fair',
        caption: 'ECE496: arguably the most important course of your undergrad. Here’s the full timeline.',
        fit: 'cover',
      },
      {
        image: '/stories/ece496/fair-2.webp',
        alt: 'Visitors talking with capstone teams at the ECE Design Fair',
        caption: 'From the first info session and team formation to months of background research…',
        fit: 'cover',
      },
      {
        image: '/stories/ece496/fair-3.webp',
        alt: 'Professor talking with students at a capstone poster board',
        caption: 'Proposals, meetings, reports, demos, and oral presentations all along the way.',
        fit: 'cover',
      },
      {
        image: '/stories/ece496/fair-4.webp',
        alt: 'Crowds gathered for the ECE Capstone Design Fair',
        caption: '…ending with the ECE Capstone Design Fair. Read the full timeline for all the dates!',
        fit: 'cover',
      },
    ],
  },
  {
    id: 'cheatsheet',
    title: '20k+ words on a 1 MB cheatsheet',
    shortTitle: '1 MB cheatsheet',
    tag: 'Projects',
    settings: 'LaTeX cheatsheet',
    postId: 'how-to-put-20k+-words-on-a-cheatsheet',
    description: 'How I squeezed a whole course into a single compact PDF cheatsheet.',
    slides: [
      {
        image: '/blog/2024-04-24-how-to-put-20k+-words-on-a-cheatsheet/01-fullpage.webp',
        alt: 'Full page view of the cheatsheet',
        caption: '20,000+ words squeezed into a single 1 MB PDF.',
        fit: 'contain',
      },
      {
        image: '/blog/2024-04-24-how-to-put-20k+-words-on-a-cheatsheet/01-zoomed.png',
        alt: 'Zoomed-in view of the cheatsheet',
        caption: 'Dense, yes — but still readable when you zoom right in.',
        fit: 'contain',
      },
      {
        image: '/blog/2024-04-24-how-to-put-20k+-words-on-a-cheatsheet/03-ece241.webp',
        alt: 'ECE241 Digital Systems cheatsheet',
        caption: 'My cheatsheet for ECE241 Digital Systems: a whole course on one sheet.',
        fit: 'contain',
      },
      {
        image: '/blog/2024-04-24-how-to-put-20k+-words-on-a-cheatsheet/02-typst.jpg',
        alt: 'Typst landing page',
        caption: 'Made with Typst: fast, scriptable, and tiny. Full breakdown in the post!',
        fit: 'contain',
      },
    ],
  },
  {
    id: 'gym',
    title: 'Back to the gym',
    shortTitle: 'Gym again',
    tag: 'Life',
    settings: 'First day back',
    postId: 'going-to-the-gym-for-the-first-time-again',
    description: 'Going back to the gym after years away — and what actually convinced me to show up.',
    slides: [
      {
        image: '/stories/gym/gym.webp',
        alt: 'Fitness room at a local community centre',
        caption: 'The fitness room at my local city community centre. The hardest part is showing up.',
        fit: 'cover',
      },
      {
        image: '/stories/gym/hevy.webp',
        alt: 'Hevy workout tracking app screenshot',
        caption: 'Tracking workouts with Hevy (and its public REST API, naturally).',
        fit: 'contain',
      },
      {
        image: '/stories/gym/first-day.webp',
        alt: 'First day back at the gym',
        caption: 'First day back. Remember: you can just do things — and it’s ok to take it easy.',
        fit: 'cover',
      },
    ],
  },
]
