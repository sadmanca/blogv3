type Cleanup = () => void

let cleanups: Cleanup[] = []
let generation = 0

export function init() {
  cleanup()

  const page = document.getElementById('guestbook-app')
  const yearbook = document.getElementById('guestbook-yearbook')
  if (!page && !yearbook) return

  const token = ++generation
  if (page) {
    import('../guestbook-page')
      .then(({ initGuestbookPage }) => {
        if (token !== generation || !page.isConnected) return
        cleanups.push(initGuestbookPage(page))
      })
      .catch((error) => console.error('[guestbook] failed to start guestbook page', error))
  } else if (yearbook) {
    import('../guestbook-yearbook')
      .then(({ initGuestbookYearbook }) => {
        if (token !== generation || !yearbook.isConnected) return
        cleanups.push(initGuestbookYearbook(yearbook))
      })
      .catch((error) => console.error('[guestbook] failed to start yearbook page', error))
  }
}

export function cleanup() {
  generation += 1
  for (const fn of cleanups) {
    try {
      fn()
    } catch {
      // ignore
    }
  }
  cleanups = []
}
