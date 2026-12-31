type TabName = 'reading' | 'watching'

let activeController: AbortController | null = null

function readTabFromUrl(): TabName | null {
  try {
    const tab = new URLSearchParams(location.search).get('tab')
    return tab === 'watching' || tab === 'reading' ? tab : null
  } catch {
    return null
  }
}

function syncTabUrl(tab: TabName) {
  if (location.pathname.replace(/\/+$/, '') !== '/library') return
  try {
    const url = new URL(location.href)
    if (tab === 'watching') url.searchParams.set('tab', 'watching')
    else url.searchParams.delete('tab')
    history.replaceState(history.state, '', url)
  } catch {
    // ignore history failures
  }
}

export function init() {
  cleanup()
  const tabHost = document.querySelector<HTMLElement>('[data-library-tabs]')
  const tabs = Array.from(
    (tabHost ?? document).querySelectorAll<HTMLButtonElement>('[data-library-tab]'),
  )
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[data-library-panel]'))
  if (tabs.length === 0 || panels.length === 0) return

  const controller = new AbortController()
  activeController = controller
  const { signal } = controller

  const applyTab = (tab: TabName, persist: boolean) => {
    tabs.forEach((button) => {
      const active = button.dataset.libraryTab === tab
      button.setAttribute('aria-selected', String(active))
      button.tabIndex = active ? 0 : -1
    })
    panels.forEach((panel) => {
      panel.hidden = panel.dataset.libraryPanel !== tab
    })
    if (persist) syncTabUrl(tab)
  }

  tabs.forEach((button, index) => {
    button.addEventListener(
      'click',
      () => {
        const tab = button.dataset.libraryTab
        if (tab === 'reading' || tab === 'watching') applyTab(tab, true)
      },
      { signal },
    )
    button.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
        event.preventDefault()
        const delta = event.key === 'ArrowRight' ? 1 : -1
        const next = tabs[(index + delta + tabs.length) % tabs.length]
        const nextTab = next?.dataset.libraryTab
        if (next && (nextTab === 'reading' || nextTab === 'watching')) {
          applyTab(nextTab, true)
          next.focus()
        }
      },
      { signal },
    )
  })

  applyTab(readTabFromUrl() ?? 'reading', false)
}

export function cleanup() {
  activeController?.abort()
  activeController = null
}
