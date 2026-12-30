/** Path-safe slug used for generated OG card filenames. */
export function ogFileSlug(postId: string) {
  return postId.replace(/\//g, '--')
}

/** Site-relative path to a generated post OG image. */
export function getOgImagePath(postId: string) {
  return `/og/${ogFileSlug(postId)}.png`
}

/** Absolute URL to the default site OG image. */
export function getSiteOgImagePath() {
  return '/og/site.png'
}
