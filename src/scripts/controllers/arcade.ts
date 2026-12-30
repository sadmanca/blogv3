type Cleanup = () => void

let cleanupFn: Cleanup | null = null
let generation = 0

export function init() {
  cleanup()
  const root = document.getElementById('arcade-app')
  if (!root) return
  const token = ++generation
  import('../arcade')
    .then(({ initArcade }) => {
      if (token !== generation || !document.getElementById('arcade-app')) return
      cleanupFn = initArcade(root)
    })
    .catch((error) => console.error('[arcade] failed to start', error))
}

export function cleanup() {
  generation += 1
  try {
    cleanupFn?.()
  } catch {
    // ignore
  }
  cleanupFn = null
}
