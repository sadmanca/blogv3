import { SITE } from '@/consts'
import rss from '@astrojs/rss'
import type { APIContext } from 'astro'
import { escapeXml, getFeedEntries, getSiteUrl } from '@/lib/feed'

export async function GET(context: APIContext) {
  try {
    const site = context.site ?? getSiteUrl()
    const entries = await getFeedEntries(site)
    const latestDate = entries.reduce(
      (latest, entry) => (entry.date > latest ? entry.date : latest),
      new Date(0),
    )
    const year = new Date().getFullYear()
    const siteHref = site.href.endsWith('/') ? site.href : `${site.href}/`
    const description = 'Sometimes boring explorations into a world of software and beyond.'
    const feedUrl = new URL('/rss.xml', site).href
    const imageUrl = new URL('/og/site.png', site).href

    return rss({
      title: SITE.title,
      description,
      site,
      trailingSlash: true,
      stylesheet: '/rss.xsl',
      xmlns: {
        dc: 'http://purl.org/dc/elements/1.1/',
        atom: 'http://www.w3.org/2005/Atom',
      },
      customData: [
        `<language>${SITE.locale.toLowerCase()}</language>`,
        latestDate.valueOf() > 0 ? `<lastBuildDate>${latestDate.toUTCString()}</lastBuildDate>` : '',
        `<generator>Astro</generator>`,
        `<copyright>© 2020-${year} Sadman Hossain. All rights reserved.</copyright>`,
        `<atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml"/>`,
        `<image><url>${escapeXml(imageUrl)}</url><title>${escapeXml(SITE.title)}</title><link>${escapeXml(siteHref)}</link></image>`,
      ]
        .filter(Boolean)
        .join(''),
      items: entries.map((entry) => ({
        title: entry.title,
        description: entry.description,
        pubDate: entry.date,
        link: entry.url,
        content: entry.html,
        categories: entry.tags,
        customData: `<dc:creator><![CDATA[Sadman Hossain]]></dc:creator>`,
      })),
    })
  } catch (error) {
    console.error('Error generating RSS feed:', error)
    return new Response('Error generating RSS feed', { status: 500 })
  }
}
