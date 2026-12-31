import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, passthroughImageService } from 'astro/config'
import cloudflare from '@astrojs/cloudflare'
import { napiImageService } from '@astrojs/image-napi'
import { buildHeadersContent } from './scripts/build-headers.mjs'
import { generateLqipMap } from './scripts/lqip-map.mjs'
import { generateOgCards } from './scripts/og-cards.mjs'
import { generateRelatedPosts } from './scripts/related-posts.mjs'
import { generateSadmanGptIndex } from './scripts/sadman-gpt-index.mjs'
import { generateLastModified } from './scripts/last-modified.mjs'

import AutoImport from 'astro-auto-import'
import indexnow from 'astro-indexnow'
import mdx from '@astrojs/mdx'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import icon from '@twodft/astro-icon'

import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark'
import rehypeExpressiveCode from 'rehype-expressive-code'
import rehypeExternalLinks from 'rehype-external-links'
import rehypeKatex from 'rehype-katex'
import remarkEmoji from 'remark-emoji'
import remarkMath from 'remark-math'

import { pluginCollapsibleSections } from '@expressive-code/plugin-collapsible-sections'
import { pluginLineNumbers } from '@expressive-code/plugin-line-numbers'

import tailwindcss from '@tailwindcss/vite'
import { generateZbsearchIndex } from './scripts/zbsearch-index.mjs'

const isDevCommand = process.argv.slice(2).includes('dev')

// IndexNow key (public; also served from public/<key>.txt). Workers Builds
// injects WORKERS_CI=1 and CI=true; local builds only submit when
// INDEXNOW_ENABLED=true. INDEXNOW_ENABLED=false disables it anywhere.
// NOTE: the key file must be live on the site before the first submission for
// a key (IndexNow/Bing permanently rejects keys submitted before the file is
// reachable), so new-key deploys keep INDEXNOW_ENABLED=false until verified.
const INDEXNOW_KEY = '1bda5f1b1b6f8494b5fddfd15061e691'
const isCiBuild = process.env.WORKERS_CI === '1' || process.env.CI === 'true'
// A committed `.indexnow-paused` marker disables submission for the build that
// deploys a brand-new key file (the key must be live before the first POST).
const indexnowPaused = existsSync(fileURLToPath(new URL('./.indexnow-paused', import.meta.url)))
const indexnowEnabled =
  !indexnowPaused &&
  (process.env.INDEXNOW_ENABLED === 'true' ||
    (isCiBuild && process.env.INDEXNOW_ENABLED !== 'false'))

function lqipIntegration() {
  return {
    name: 'lqip-map',
    hooks: {
      'astro:config:setup': async ({ logger }: { logger: { info: (message: string) => void } }) => {
        const result = await generateLqipMap()
        logger.info(`Generated LQIP map (${result.generated} images)`)
      },
    },
  }
}

function zbsearchIndexIntegration() {
  return {
    name: 'zbsearch-index',
    hooks: {
      'astro:config:setup': async ({ logger }: { logger: { info: (message: string) => void } }) => {
        const result = await generateZbsearchIndex()
        logger.info(
          `Generated ZBSearch index (${result.records} records, ${result.staticFiles} static files)`,
        )
      },
    },
  }
}

function ogCardsIntegration() {
  return {
    name: 'og-cards',
    hooks: {
      'astro:config:setup': async ({ logger }: { logger: { info: (message: string) => void } }) => {
        const result = await generateOgCards()
        logger.info(
          `Generated OG cards (${result.total} total; ${result.generated} generated, ${result.cached} cached)`,
        )
      },
    },
  }
}

function sadmanGptIndexIntegration() {
  return {
    name: 'sadman-gpt-index',
    hooks: {
      'astro:config:setup': async ({ logger }: { logger: { info: (message: string) => void } }) => {
        const result = await generateSadmanGptIndex()
        logger.info(
          `Generated SadmanGPT index (${result.posts} posts, ${result.chunks} chunks; ${result.embedded} embedded, ${result.cached} cached${result.fallback ? ', keyword fallback' : ''})`,
        )
      },
    },
  }
}

function cleanBuildOutputIntegration() {
  let rootUrl: URL | null = null
  return {
    name: 'clean-build-output',
    hooks: {
      // Workers Builds restores .cloudflare/output from its build cache, which can leave
      // public files (notably _headers) stale because the build skips copying files whose
      // cached output looks newer. Clear the output directory at the start of every build
      // so public assets, _headers/_redirects, and generated pages are always fresh.
      'astro:config:setup': ({ command, config }: { command: string; config: { root: URL } }) => {
        rootUrl = config.root
        if (command !== 'build') return
        rmSync(new URL('./.cloudflare/output', config.root), { recursive: true, force: true })
        // Workers Builds' build cache can also restore a stale copy of public/,
        // which would re-add files deleted from git (e.g. a retired IndexNow key
        // file). Remove retired public files explicitly before Astro copies public/.
        for (const stale of ['public/d72f5e4d6efbc450ac22f0b9ed40293b.txt']) {
          rmSync(new URL(`./${stale}`, config.root), { force: true })
        }
      },
      // Belt-and-braces: after every build, write _headers straight into the output
      // assets directory from scripts/build-headers.mjs. Workers Builds' build cache can
      // restore an older copy of public/ (which previously left public/_headers stale and
      // silently dropped the API CORS/cache rules from the deployed version), so the
      // canonical header rules must come from the current commit at build time.
      'astro:build:done': ({ dir, logger }: { dir: URL; logger: { info: (message: string) => void } }) => {
        if (!rootUrl) return
        const content = buildHeadersContent()
        const targets = [
          new URL('./_headers', dir),
          new URL('./.cloudflare/output/v1/workers/default/assets/_headers', rootUrl),
        ]
        const written = new Set<string>()
        for (const target of targets) {
          if (written.has(target.href)) continue
          written.add(target.href)
          const targetPath = fileURLToPath(target)
          mkdirSync(fileURLToPath(new URL('.', target)), { recursive: true })
          writeFileSync(targetPath, content)
        }
        for (const stale of ['d72f5e4d6efbc450ac22f0b9ed40293b.txt']) {
          rmSync(new URL(`./.cloudflare/output/v1/workers/default/assets/${stale}`, rootUrl), {
            force: true,
          })
        }
        logger.info(
          `Synced _headers to build output (${Buffer.byteLength(content)} bytes, api rules: ${content.includes('/api/posts.json')})`,
        )
      },
    },
  }
}

function lastModifiedIntegration() {
  return {
    name: 'last-modified',
    hooks: {
      'astro:config:setup': async ({ logger }: { logger: { info: (message: string) => void } }) => {
        const result = generateLastModified()
        logger.info(
          `Generated last-modified map (${result.total} posts${result.shallow ? ', shallow clone — commit dates omitted' : ''})`,
        )
      },
    },
  }
}

function relatedPostsIntegration() {
  return {
    name: 'related-posts',
    hooks: {
      'astro:config:setup': async ({ logger }: { logger: { info: (message: string) => void } }) => {
        const result = await generateRelatedPosts()
        logger.info(
          `Generated related posts (${result.posts} posts; ${result.embedded} embedded, ${result.cached} cached${result.fallback ? ', fallback' : ''})`,
        )
      },
    },
  }
}

const expressiveCodePlugin = [
  rehypeExpressiveCode,
  {
    themes: ['catppuccin-macchiato'],
    defaultProps: {
      wrap: true,
      preserveIndent: true,
      showLineNumbers: true,
      overridesByLang: {
        'bash,sh,zsh': { wrap: false },
      },
      collapseStyle: 'collapsible-auto',
    },
    styleOverrides: {
      codeFontSize: '0.9rem',
      codeFontFamily:
        "Iosevka, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
      uiFontFamily:
        "Bricolage Grotesque, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans', sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'",
      borderWidth: '2.5px',
    },
    plugins: [pluginCollapsibleSections(), pluginLineNumbers()],
  },
] satisfies [typeof rehypeExpressiveCode, NonNullable<Parameters<typeof rehypeExpressiveCode>[0]>]

export default defineConfig({
  trailingSlash: 'ignore',
  site: 'https://sadman.ca',
  // Preserve Astro v6 whitespace handling between inline elements (v7 defaults to 'jsx').
  compressHTML: true,
  output: 'static',
  adapter: cloudflare({
    imageService: 'compile',
    // The Rust (@napi-rs/image) image service needs Node during build-time
    // prerendering; output is still static and served from Workers assets.
    prerenderEnvironment: 'node',
  }),
  
  image: {
    service: {
      build: napiImageService(),
      runtime: passthroughImageService(),
    },
    // Enable modern image formats with fallbacks
    domains: ['sadman.ca'],
    remotePatterns: [{ protocol: 'https' }],
  },
  integrations: [
    cleanBuildOutputIntegration(),
    zbsearchIndexIntegration(),
    lqipIntegration(),
    ogCardsIntegration(),
    sadmanGptIndexIntegration(),
    relatedPostsIntegration(),
    lastModifiedIntegration(),
    AutoImport({
      imports: [
        './src/components/mdx/Callout.astro',
        './src/components/mdx/Code.astro',
        './src/components/mdx/CodeToggle.astro',
        './src/components/mdx/GoodreadsGrid.astro',
        './src/components/mdx/TraktGrid.astro',
        './src/components/mdx/Timeline.astro',
        './src/components/mdx/TimelineEntry.astro',
        './src/components/mdx/Marquee.astro',
        './src/components/mdx/RedditPost.astro',
      ],
    }),
    mdx(),
    react(),
    sitemap(),
    icon(),
    indexnow({
      key: INDEXNOW_KEY,
      enabled: indexnowEnabled,
      dryRun: process.env.INDEXNOW_DRY_RUN === 'true',
      logMode: 'normal',
      retryAttempts: 2,
      retryBaseDelayMs: 500,
      retryMaxDelayMs: 2000,
      buildOutputDir: './.cloudflare/output/v1/workers/default/assets',
    }),
  ],
  vite: {
    plugins: [tailwindcss()] as any,
    ...(isDevCommand
      ? {
          optimizeDeps: {
            include: ['react', 'react-dom', 'lucide-react', 'clsx', 'tailwind-merge'],
            exclude: ['@astrojs/mdx'],
          },
        }
      : {}),
    ssr: {
      // Remove JSDOM from externals since we no longer use it
    },
    build: {
      // Optimize chunk size
      chunkSizeWarningLimit: 1000,
      // Enable minification
      minify: 'esbuild',
      // Enable source maps for debugging
      sourcemap: false, // Disable in production for smaller builds
      // Asset optimization
      assetsInlineLimit: 4096, // Inline small assets as base64
    },
  },
  server: {
    port: 1234,
    host: true,
  },
  devToolbar: {
    enabled: false,
  },
  markdown: {
    syntaxHighlight: false,
    // Astro 7 defaults to Sätteri; keep the remark/rehype ecosystem plugins on unified().
    processor: unified({
      remarkPlugins: [remarkMath, remarkEmoji],
      rehypePlugins: [
        [
          rehypeExternalLinks,
          {
            target: '_blank',
            rel: ['nofollow', 'noreferrer', 'noopener'],
            content: { type: "text", value: " ↗" }, // ⤴
            contentProperties: { "aria-hidden": true, class: "no-select" },
          },
        ],
        rehypeHeadingIds,
        rehypeKatex,
        ...(isDevCommand ? [] : [expressiveCodePlugin]),
      ],
    }),
  },
  redirects: {

    '/posts/on-keeping-a-journal': '/blog/on-keeping-a-journal',
    '/posts/coming-up-with-good-ideas': '/blog/coming-up-with-good-ideas',
    '/posts/how-i-deal-with-email': '/blog/how-i-deal-with-email',
    '/posts/why-i-use-trello': '/blog/why-i-use-trello',
    '/posts/a-guide-to-learning': '/blog/a-guide-to-learning/',
    '/posts/my-old-vs-code-setup': '/blog/my-old-vs-code-setup/',
    '/posts/advice-for-high-school-freshmen': '/blog/advice-for-high-school-freshmen/',
    '/posts/analyzing-pey-postings-part-1': '/blog/analyzing-pey-postings-part-1/',
    '/posts/software-showcase-01-asciinema': '/blog/software-showcase-01-asciinema/',
    '/posts/how-to-put-20k+-words-on-a-cheatsheet': '/blog/how-to-put-20k+-words-on-a-cheatsheet/',
    '/posts/work-study-at-uoft': '/blog/work-study-at-uoft/',
    '/posts/pey-coop-jobs-at-uoft': '/blog/pey-coop-jobs-at-uoft/',
    '/posts/what-i-read-in-2024': '/blog/what-i-read-in-2024',
    '/posts/what-i-watched-in-2024': '/blog/what-i-watched-in-2024',
    '/posts/uoft-ece-upper-year-course-reviews': '/blog/uoft-ece-upper-year-course-reviews/',
    '/posts/how-to-use-goodreads-data-in-astro': '/blog/how-to-use-goodreads-data-in-astro',
    '/posts/ece496-timeline': '/blog/ece496-timeline',
    '/posts/find-joy-in-the-boring-bits-of-life': '/blog/find-joy-in-the-boring-bits-of-life',
    '/posts/going-to-the-gym-for-the-first-time-again': '/blog/going-to-the-gym-for-the-first-time-again',

    '/post/on-keeping-a-journal': '/blog/on-keeping-a-journal',
    '/post/coming-up-with-good-ideas': '/blog/coming-up-with-good-ideas',
    '/post/how-i-deal-with-email': '/blog/how-i-deal-with-email',
    '/post/why-i-use-trello': '/blog/why-i-use-trello',
    '/post/a-guide-to-learning': '/blog/a-guide-to-learning/',
    '/post/my-old-vs-code-setup': '/blog/my-old-vs-code-setup/',
    '/post/advice-for-high-school-freshmen': '/blog/advice-for-high-school-freshmen/',
    '/post/analyzing-pey-postings-part-1': '/blog/analyzing-pey-postings-part-1/',
    '/post/software-showcase-01-asciinema': '/blog/software-showcase-01-asciinema/',
    '/post/how-to-put-20k+-words-on-a-cheatsheet': '/blog/how-to-put-20k+-words-on-a-cheatsheet/',
    '/post/work-study-at-uoft': '/blog/work-study-at-uoft/',
    '/post/pey-coop-jobs-at-uoft': '/blog/pey-coop-jobs-at-uoft/',
    '/post/what-i-read-in-2024': '/blog/what-i-read-in-2024',
    '/post/what-i-watched-in-2024': '/blog/what-i-watched-in-2024',
    '/post/uoft-ece-upper-year-course-reviews': '/blog/uoft-ece-upper-year-course-reviews/',
    '/post/how-to-use-goodreads-data-in-astro': '/blog/how-to-use-goodreads-data-in-astro',
    '/post/ece496-timeline': '/blog/ece496-timeline',
    '/post/find-joy-in-the-boring-bits-of-life': '/blog/find-joy-in-the-boring-bits-of-life',
    '/post/going-to-the-gym-for-the-first-time-again': '/blog/going-to-the-gym-for-the-first-time-again',    

    '/categories': '/tags',
    '/archives': '/blog',
    '/feed': '/rss.xml',
    '/feed.xml': '/rss.xml',
    '/rss': '/rss.xml',
    '/jsonfeed': '/feed.json',
    '/passport': '/guestbook/',
    '/media': '/watching/',

    '/magellan-101/': '/blog/uoft-ece-upper-year-course-reviews/',

    // Aliases for the standalone dashboards in public/*.html.
    //
    // Do NOT redirect these to `*.html`. Cloudflare Workers static assets
    // (html_handling: "auto-trailing-slash") already serves `/foo` from
    // `foo.html` and 307s `/foo.html` back to `/foo` — so a `/foo` -> `/foo.html`
    // rule is an infinite redirect loop. Aliases must target the extension-less
    // path, and a page's own slug needs no rule at all.
    '/uoft-work-study-2025': '/uoft-work-study-2025-summer',
    '/uoft-work-study-jobs-2025': '/uoft-work-study-2025-summer',
    '/uoft-work-study-jobs-2024': '/uoft-work-study-2024',
    '/work-study': '/uoft-work-study-2024',
    '/uoft-work-study': '/uoft-work-study-2024',
  },
})
