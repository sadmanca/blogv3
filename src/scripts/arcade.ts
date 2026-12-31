type BookData = { title: string; cover: string }
type GuessPost = { title: string; tag: string; year: number }
type Sentence = { text: string; source: string }
type MemoryPair = { id: string; name: string; flag: string }
type TriviaQuestion = { question: string; options: string[]; answer: number; note: string }
type Cleanup = () => void

function readJson<T>(id: string, fallback: T): T {
  try {
    const el = document.getElementById(id)
    if (!el?.textContent) return fallback
    return JSON.parse(el.textContent) as T
  } catch {
    return fallback
  }
}

function storageGet(key: string, fallback = 0): number {
  try {
    const raw = localStorage.getItem(key)
    const value = Number(raw)
    return Number.isFinite(value) ? value : fallback
  } catch {
    return fallback
  }
}

function storageSet(key: string, value: number) {
  try {
    localStorage.setItem(key, String(value))
  } catch {
    // ignore private mode / storage failures
  }
}

function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    try {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.append(area)
      area.select()
      const ok = document.execCommand('copy')
      area.remove()
      return ok
    } catch {
      return false
    }
  }
}

async function copyWithFeedback(button: HTMLButtonElement | null, text: string) {
  if (!button) return
  const ok = await copyText(text)
  const original = button.innerHTML
  button.textContent = ok ? 'Copied!' : 'Copy failed'
  window.setTimeout(() => {
    if (button.isConnected) button.innerHTML = original
  }, 1400)
}

export function initArcade(root: HTMLElement): Cleanup {
  const abort = new AbortController()
  const { signal } = abort
  const cleanups: Cleanup[] = []

  // ── Secret mode (Konami code / ?konami=1) ──
  const secretEl = root.querySelector<HTMLElement>('[data-arcade-secret]')
  const revealSecret = () => {
    root.classList.add('is-konami')
    if (secretEl) secretEl.hidden = false
  }
  if (new URLSearchParams(window.location.search).get('konami') === '1') revealSecret()
  window.addEventListener('sadman:konami', revealSecret, { signal })

  // ── Game 1: Book Spine Stack ──
  const stackCanvas = root.querySelector<HTMLCanvasElement>('[data-stack-canvas]')
  const stackCtx = stackCanvas?.getContext('2d') ?? null
  if (stackCanvas && stackCtx) {
    const ctx = stackCtx
    const scoreEl = root.querySelector<HTMLElement>('[data-stack-score]')
    const bestEl = root.querySelector<HTMLElement>('[data-stack-best]')
    const statusEl = root.querySelector<HTMLElement>('[data-stack-status]')
    const dropBtn = root.querySelector<HTMLButtonElement>('[data-stack-drop]')
    const restartBtn = root.querySelector<HTMLButtonElement>('[data-stack-restart]')
    const copyBtn = root.querySelector<HTMLButtonElement>('[data-stack-copy]')
    const books = readJson<BookData[]>('arcade-books-data', [])
    const images = books.map((book) => {
      const img = new Image()
      img.src = book.cover
      return img
    })

    const W = 320
    const H = 400
    const BH = 26
    const GAP = 2
    const BASE_W = 172
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    stackCanvas.width = W * dpr
    stackCanvas.height = H * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    type Block = { x: number; width: number; book: number }
    let blocks: Block[] = []
    let current = { x: 0, width: BASE_W, dir: 1, book: 1 }
    let score = 0
    let best = storageGet('sadman:arcade:stack:v1')
    let state: 'playing' | 'over' = 'playing'
    let speed = prefersReducedMotion() ? 46 : 76
    let lastTime = 0
    let raf = 0
    let visible = true
    const baseY = H - 18 - BH

    if (bestEl) bestEl.textContent = String(best)

    function roundRectPath(x: number, y: number, w: number, h: number, r: number) {
      const rr = Math.max(0, Math.min(r, w / 2, h / 2))
      ctx.beginPath()
      ctx.moveTo(x + rr, y)
      ctx.arcTo(x + w, y, x + w, y + h, rr)
      ctx.arcTo(x + w, y + h, x, y + h, rr)
      ctx.arcTo(x, y + h, x, y, rr)
      ctx.arcTo(x, y, x + w, y, rr)
      ctx.closePath()
    }

    function blockY(index: number) {
      const viewShift = Math.max(0, (blocks.length - 8) * (BH + GAP))
      return baseY - index * (BH + GAP) + viewShift
    }

    function currentY() {
      return blockY(blocks.length)
    }

    function drawBlock(x: number, y: number, w: number, bookIndex: number) {
      if (w <= 0) return
      ctx.save()
      roundRectPath(x, y, w, BH, 5)
      ctx.clip()
      const img = images.length ? images[bookIndex % images.length] : null
      if (img && img.complete && img.naturalWidth > 0) {
        const cropH = Math.min(img.naturalHeight, Math.max(1, img.naturalHeight * 0.34))
        const cropY = (img.naturalHeight - cropH) / 2
        ctx.drawImage(img, 0, cropY, img.naturalWidth, cropH, x, y, w, BH)
        ctx.fillStyle = 'rgba(8, 6, 18, 0.24)'
        ctx.fillRect(x, y, w, BH)
      } else {
        ctx.fillStyle = `hsl(${(bookIndex * 47 + 24) % 360} 46% 36%)`
        ctx.fillRect(x, y, w, BH)
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.09)'
      ctx.fillRect(x + 4, y + 3, 2, BH - 6)
      ctx.restore()
      ctx.save()
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)'
      ctx.lineWidth = 1
      roundRectPath(x + 0.5, y + 0.5, w - 1, BH - 1, 5)
      ctx.stroke()
      ctx.restore()
    }

    function draw() {
      const grad = ctx.createLinearGradient(0, 0, 0, H)
      grad.addColorStop(0, '#120c28')
      grad.addColorStop(1, '#07050f')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
      for (let i = 0; i < 22; i += 1) {
        const sx = (i * 73 + 17) % W
        const sy = (i * 41 + 11) % (H - 90)
        ctx.fillRect(sx, sy, 1.5, 1.5)
      }
      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)'
      ctx.fillRect(0, H - 18, W, 1)

      blocks.forEach((block, index) => {
        drawBlock(block.x, blockY(index), block.width, block.book)
      })

      if (state === 'playing') {
        const y = currentY()
        const prev = blocks[blocks.length - 1]
        if (prev) {
          ctx.save()
          ctx.strokeStyle = 'rgba(196, 181, 253, 0.4)'
          ctx.setLineDash([4, 4])
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(prev.x, y + BH + 3)
          ctx.lineTo(prev.x, y - 5)
          ctx.moveTo(prev.x + prev.width, y + BH + 3)
          ctx.lineTo(prev.x + prev.width, y - 5)
          ctx.stroke()
          ctx.restore()
        }
        drawBlock(current.x, y, current.width, current.book)
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)'
      ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace'
      ctx.fillText(`${score} book${score === 1 ? '' : 's'}`, 10, 18)
      if (state === 'over') {
        ctx.fillStyle = 'rgba(7, 5, 15, 0.66)'
        ctx.fillRect(0, H / 2 - 38, W, 76)
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        ctx.font = '700 18px ui-sans-serif, system-ui, sans-serif'
        ctx.fillText('The stack toppled!', W / 2, H / 2 - 4)
        ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif'
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)'
        ctx.fillText(`Score: ${score} · Best: ${best}`, W / 2, H / 2 + 18)
        ctx.textAlign = 'left'
      }
    }

    function recordBest() {
      if (score > best) {
        best = score
        storageSet('sadman:arcade:stack:v1', best)
        if (bestEl) bestEl.textContent = String(best)
      }
    }

    function reset() {
      blocks = [{ x: (W - BASE_W) / 2, width: BASE_W, book: 0 }]
      current = { x: 0, width: BASE_W, dir: 1, book: 1 }
      score = 0
      state = 'playing'
      speed = prefersReducedMotion() ? 46 : 76
      if (scoreEl) scoreEl.textContent = '0'
      if (statusEl) statusEl.textContent = 'Tap, click, or press Space to drop the next book.'
      draw()
    }

    function drop() {
      if (state === 'over') {
        reset()
        return
      }
      const prev = blocks[blocks.length - 1]
      const left = Math.max(prev.x, current.x)
      const right = Math.min(prev.x + prev.width, current.x + current.width)
      const overlap = Math.max(0, right - left)
      if (overlap <= 4) {
        state = 'over'
        recordBest()
        if (statusEl) {
          statusEl.textContent = `The stack toppled at ${score} book${score === 1 ? '' : 's'}! Press Drop or Restart to play again.`
        }
        draw()
        return
      }
      const perfect = Math.abs(current.x - prev.x) <= 3
      const block: Block = {
        x: perfect ? prev.x : left,
        width: perfect ? prev.width : overlap,
        book: current.book,
      }
      blocks.push(block)
      score += 1
      recordBest()
      if (scoreEl) scoreEl.textContent = String(score)
      if (block.width < 26) {
        state = 'over'
        recordBest()
        if (statusEl) {
          statusEl.textContent = `Too thin to balance at ${score} book${score === 1 ? '' : 's'}! Press Drop or Restart to play again.`
        }
        draw()
        return
      }
      speed = Math.min(150, speed + 3)
      const nextBook = blocks.length % Math.max(1, books.length || 1)
      current = {
        x: current.dir > 0 ? 0 : W - block.width,
        width: block.width,
        dir: current.dir > 0 ? -1 : 1,
        book: nextBook,
      }
      if (statusEl) statusEl.textContent = `${score} book${score === 1 ? '' : 's'} stacked — keep it steady!`
      draw()
    }

    function frame(now: number) {
      const dt = lastTime ? Math.min(50, now - lastTime) : 16
      lastTime = now
      if (visible && state === 'playing') {
        const maxX = W - current.width
        current.x += (current.dir * speed * dt) / 1000
        if (current.x <= 0) {
          current.x = 0
          current.dir = 1
        } else if (current.x >= maxX) {
          current.x = maxX
          current.dir = -1
        }
      }
      draw()
      raf = requestAnimationFrame(frame)
    }

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              visible = entries.some((entry) => entry.isIntersecting)
              if (!visible) lastTime = 0
            },
            { threshold: 0.05 },
          )
        : null
    observer?.observe(stackCanvas)

    stackCanvas.addEventListener('click', drop, { signal })
    dropBtn?.addEventListener('click', drop, { signal })
    restartBtn?.addEventListener('click', reset, { signal })
    copyBtn?.addEventListener(
      'click',
      () => {
        void copyWithFeedback(
          copyBtn,
          `Book Spine Stack: ${score} book${score === 1 ? '' : 's'} stacked (best ${best}) — https://sadman.ca/arcade/`,
        )
      },
      { signal },
    )
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.defaultPrevented) return
        const target = event.target as HTMLElement | null
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.tagName === 'BUTTON' ||
            target.tagName === 'A' ||
            target.isContentEditable)
        ) {
          return
        }
        if (event.key === ' ' || event.key === 'Spacebar' || event.key === 'Enter') {
          if (!visible) return
          event.preventDefault()
          drop()
        }
      },
      { signal },
    )

    reset()
    raf = requestAnimationFrame(frame)
    cleanups.push(() => {
      cancelAnimationFrame(raf)
      observer?.disconnect()
    })
  }

  // ── Game 2: Post Guess ──
  const guessWordEl = root.querySelector<HTMLElement>('[data-guess-word]')
  const guessPosts = readJson<GuessPost[]>('arcade-posts-data', [])
  if (guessWordEl && guessPosts.length > 0) {
    const hintEl = root.querySelector<HTMLElement>('[data-guess-hint]')
    const statusEl = root.querySelector<HTMLElement>('[data-guess-status]')
    const keyboardEl = root.querySelector<HTMLElement>('[data-guess-keyboard]')
    const streakEl = root.querySelector<HTMLElement>('[data-guess-streak]')
    const bestEl = root.querySelector<HTMLElement>('[data-guess-best]')
    const newBtn = root.querySelector<HTMLButtonElement>('[data-guess-new]')
    const copyBtn = root.querySelector<HTMLButtonElement>('[data-guess-copy]')
    const MAX_MISSES = 6
    const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    let postIndex = Math.floor(Math.random() * guessPosts.length)
    let guessed = new Set<string>()
    let revealed = new Set<string>()
    let misses = 0
    let state: 'playing' | 'won' | 'lost' = 'playing'
    let streak = storageGet('sadman:arcade:guess:streak:v1')
    let best = storageGet('sadman:arcade:guess:best:v1')
    const keys = new Map<string, HTMLButtonElement>()

    if (streakEl) streakEl.textContent = String(streak)
    if (bestEl) bestEl.textContent = String(best)

    if (keyboardEl) {
      keyboardEl.replaceChildren()
      for (const char of ALPHABET) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'arcade-key'
        btn.textContent = char
        btn.setAttribute('aria-label', `Guess ${char}`)
        btn.addEventListener('click', () => guessLetter(char), { signal })
        keyboardEl.append(btn)
        keys.set(char, btn)
      }
    }

    const currentPost = () => guessPosts[postIndex % guessPosts.length]

    function renderGuess() {
      const post = currentPost()
      const upper = post.title.toUpperCase()
      const display = [...upper]
        .map((ch) => (/[A-Z]/.test(ch) ? (revealed.has(ch) ? ch : '_') : ch))
        .join('')
      guessWordEl!.textContent = display
      guessWordEl!.setAttribute('aria-label', `Post title: ${display}`)
      if (hintEl) {
        hintEl.textContent = `Hint: #${post.tag} · ${post.year} · misses ${misses}/${MAX_MISSES}`
      }
      for (const [char, btn] of keys) {
        const isGuessed = guessed.has(char)
        btn.disabled = isGuessed
        btn.classList.toggle('is-hit', isGuessed && upper.includes(char))
        btn.classList.toggle('is-miss', isGuessed && !upper.includes(char))
      }
    }

    function newPost() {
      if (guessPosts.length > 1) {
        let next = postIndex
        while (next === postIndex) next = Math.floor(Math.random() * guessPosts.length)
        postIndex = next
      }
      guessed = new Set()
      revealed = new Set()
      misses = 0
      state = 'playing'
      if (statusEl) statusEl.textContent = 'Guess a letter to begin.'
      renderGuess()
    }

    function winGuess() {
      state = 'won'
      streak += 1
      if (streak > best) {
        best = streak
        storageSet('sadman:arcade:guess:best:v1', best)
      }
      storageSet('sadman:arcade:guess:streak:v1', streak)
      if (streakEl) streakEl.textContent = String(streak)
      if (bestEl) bestEl.textContent = String(best)
      if (statusEl) {
        statusEl.textContent = `Solved with ${misses} miss${misses === 1 ? '' : 'es'}! Streak: ${streak}.`
      }
    }

    function loseGuess() {
      state = 'lost'
      streak = 0
      storageSet('sadman:arcade:guess:streak:v1', streak)
      if (streakEl) streakEl.textContent = '0'
      const upper = currentPost().title.toUpperCase()
      for (const ch of upper) if (/[A-Z]/.test(ch)) revealed.add(ch)
      if (statusEl) statusEl.textContent = `Out of guesses — the post was “${currentPost().title}”.`
    }

    function guessLetter(letter: string) {
      if (state !== 'playing') return
      const char = letter.toUpperCase()
      if (!/^[A-Z]$/.test(char) || guessed.has(char)) return
      guessed.add(char)
      const upper = currentPost().title.toUpperCase()
      if (upper.includes(char)) {
        revealed.add(char)
        if ([...upper].every((ch) => !/[A-Z]/.test(ch) || revealed.has(ch))) {
          winGuess()
        } else if (statusEl) {
          statusEl.textContent = `Nice — “${char}” is in the title.`
        }
      } else {
        misses += 1
        if (misses >= MAX_MISSES) {
          loseGuess()
        } else if (statusEl) {
          statusEl.textContent = `No “${char}” — ${MAX_MISSES - misses} miss${MAX_MISSES - misses === 1 ? '' : 'es'} left.`
        }
      }
      renderGuess()
    }

    newBtn?.addEventListener('click', newPost, { signal })
    copyBtn?.addEventListener(
      'click',
      () => {
        const post = currentPost()
        const result =
          state === 'won'
            ? `Post Guess: solved “${post.title}” with ${misses} miss${misses === 1 ? '' : 'es'} · streak ${streak} (best ${best})`
            : state === 'lost'
              ? `Post Guess: missed “${post.title}” · best streak ${best}`
              : `Post Guess: stuck on a ${post.title.length}-character title`
        void copyWithFeedback(copyBtn, `${result} — https://sadman.ca/arcade/`)
      },
      { signal },
    )
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return
        const target = event.target as HTMLElement | null
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return
        }
        if (/^[a-z]$/i.test(event.key)) {
          event.preventDefault()
          guessLetter(event.key)
        }
      },
      { signal },
    )
    renderGuess()
  }

  // ── Game 3: Typing Sprint ──
  const typeInput = root.querySelector<HTMLTextAreaElement>('[data-type-input]')
  const typeTarget = root.querySelector<HTMLElement>('[data-type-target]')
  if (typeInput && typeTarget) {
    const sentences = readJson<Sentence[]>('arcade-sentences-data', [])
    const fallback: Sentence = {
      text: 'The quick brown fox jumps over the lazy dog while the blog keeps on writing.',
      source: 'Classic pangram',
    }
    const wpmEl = root.querySelector<HTMLElement>('[data-type-wpm]')
    const bestEl = root.querySelector<HTMLElement>('[data-type-best]')
    const accEl = root.querySelector<HTMLElement>('[data-type-acc]')
    const statusEl = root.querySelector<HTMLElement>('[data-type-status-text]')
    const newBtn = root.querySelector<HTMLButtonElement>('[data-type-new]')
    const copyBtn = root.querySelector<HTMLButtonElement>('[data-type-copy]')
    let index = Math.floor(Math.random() * Math.max(1, sentences.length))
    let target = ''
    let spans: HTMLSpanElement[] = []
    let startTime: number | null = null
    let done = false
    let finalWpm = 0
    let finalAcc = 100
    let best = storageGet('sadman:arcade:type:v1')

    if (bestEl) bestEl.textContent = String(best)

    function setSentence(focus = false) {
      const item = sentences.length ? sentences[index % sentences.length] : fallback
      target = item.text
      spans = []
      typeTarget!.replaceChildren()
      for (const ch of target) {
        const span = document.createElement('span')
        span.textContent = ch
        span.className = 'is-pending'
        typeTarget!.append(span)
        spans.push(span)
      }
      typeInput!.value = ''
      typeInput!.disabled = false
      startTime = null
      done = false
      finalWpm = 0
      finalAcc = 100
      if (wpmEl) wpmEl.textContent = '0'
      if (accEl) accEl.textContent = '100%'
      if (statusEl) statusEl.textContent = `New sentence from “${item.source}” — start typing.`
      if (focus) typeInput!.focus()
    }

    function finishTyping(wpm: number, accuracy: number) {
      done = true
      finalWpm = Math.max(1, wpm)
      finalAcc = accuracy
      if (finalWpm > best) {
        best = finalWpm
        storageSet('sadman:arcade:type:v1', best)
        if (bestEl) bestEl.textContent = String(best)
      }
      if (wpmEl) wpmEl.textContent = String(finalWpm)
      if (accEl) accEl.textContent = `${finalAcc}%`
      if (statusEl) {
        statusEl.textContent = `Done! ${finalWpm} WPM at ${finalAcc}% accuracy${finalWpm >= best ? ' — new best!' : ''}`
      }
      typeInput!.disabled = true
    }

    function renderTyping() {
      const typed = typeInput!.value
      spans.forEach((span, i) => {
        if (i >= typed.length) span.className = 'is-pending'
        else if (typed[i] === target[i]) span.className = 'is-ok'
        else span.className = 'is-bad'
      })
      const typedChars = [...typed]
      const correct = typedChars.filter((ch, i) => ch === target[i]).length
      const accuracy = typedChars.length
        ? Math.max(0, Math.round((correct / typedChars.length) * 100))
        : 100
      if (accEl) accEl.textContent = `${accuracy}%`
      if (startTime !== null && typed.length > 0) {
        const elapsedMinutes = Math.max(0.05, (performance.now() - startTime) / 60000)
        const wpm = Math.round(typedChars.length / 5 / elapsedMinutes)
        if (wpmEl) wpmEl.textContent = String(wpm)
        if (typed === target) finishTyping(wpm, accuracy)
      }
    }

    typeInput.addEventListener(
      'input',
      () => {
        if (done) return
        if (startTime === null && typeInput.value.length > 0) startTime = performance.now()
        renderTyping()
      },
      { signal },
    )
    newBtn?.addEventListener(
      'click',
      () => {
        index += 1
        setSentence(true)
      },
      { signal },
    )
    copyBtn?.addEventListener(
      'click',
      () => {
        const text = done
          ? `Typing Sprint: ${finalWpm} WPM at ${finalAcc}% accuracy (best ${best} WPM) — https://sadman.ca/arcade/`
          : `Typing Sprint: currently at ${wpmEl?.textContent ?? '0'} WPM`
        void copyWithFeedback(copyBtn, text)
      },
      { signal },
    )
    setSentence()
  }

  // ── Game 4: Passport Match ──
  const memoryGrid = root.querySelector<HTMLElement>('[data-memory-grid]')
  const memoryPairs = readJson<MemoryPair[]>('arcade-memory-data', [])
  if (memoryGrid && memoryPairs.length > 0) {
    const movesEl = root.querySelector<HTMLElement>('[data-memory-moves]')
    const bestEl = root.querySelector<HTMLElement>('[data-memory-best]')
    const statusEl = root.querySelector<HTMLElement>('[data-memory-status]')
    const restartBtn = root.querySelector<HTMLButtonElement>('[data-memory-restart]')
    const copyBtn = root.querySelector<HTMLButtonElement>('[data-memory-copy]')
    const KEY = 'sadman:arcade:memory:v1'

    type MemoryCard = MemoryPair & { key: string }
    let best = storageGet(KEY, 0)
    let cards: MemoryCard[] = []
    let flipped: number[] = []
    let matched = new Set<number>()
    let moves = 0
    let lock = false
    let won = false
    let flipTimer: number | null = null

    const renderBest = () => {
      if (bestEl) bestEl.textContent = best > 0 ? String(best) : '—'
    }
    const setMoves = () => {
      if (movesEl) movesEl.textContent = String(moves)
    }
    const setStatus = (text: string) => {
      if (statusEl) statusEl.textContent = text
    }

    const buildDeck = () => {
      const deck: MemoryCard[] = []
      memoryPairs.forEach((pair) => {
        deck.push({ ...pair, key: `${pair.id}-a` })
        deck.push({ ...pair, key: `${pair.id}-b` })
      })
      for (let i = deck.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
      }
      return deck
    }

    const syncCard = (index: number) => {
      const btn = memoryGrid.querySelector<HTMLButtonElement>(`[data-memory-card="${index}"]`)
      if (!btn) return
      const card = cards[index]
      const isFaceUp = flipped.includes(index) || matched.has(index)
      btn.classList.toggle('is-flipped', isFaceUp)
      btn.classList.toggle('is-matched', matched.has(index))
      btn.setAttribute('aria-label', isFaceUp ? `${card.name} stamp` : 'Hidden stamp card')
      btn.disabled = matched.has(index)
    }

    const finishMemory = () => {
      won = true
      const newBest = best === 0 || moves < best
      if (newBest) {
        best = moves
        storageSet(KEY, best)
        renderBest()
      }
      setStatus(
        `All matched in ${moves} move${moves === 1 ? '' : 's'}${newBest ? ' — new best!' : ''}.`,
      )
    }

    const flipCard = (index: number) => {
      if (lock || won || matched.has(index) || flipped.includes(index)) return
      if (!cards[index]) return
      flipped.push(index)
      syncCard(index)
      if (flipped.length < 2) {
        setStatus('Pick another stamp.')
        return
      }
      moves += 1
      setMoves()
      const [first, second] = flipped
      if (cards[first].id === cards[second].id) {
        matched.add(first)
        matched.add(second)
        const pairName = cards[first].name
        flipped = []
        syncCard(first)
        syncCard(second)
        if (matched.size === cards.length) {
          finishMemory()
        } else {
          const remaining = cards.length / 2 - matched.size / 2
          setStatus(`Matched ${pairName}! ${remaining} pair${remaining === 1 ? '' : 's'} left.`)
        }
      } else {
        lock = true
        setStatus('No match — keep looking.')
        flipTimer = window.setTimeout(() => {
          flipTimer = null
          const [a, b] = flipped
          flipped = []
          syncCard(a)
          syncCard(b)
          lock = false
        }, 760)
      }
    }

    const newDeck = () => {
      if (flipTimer !== null) {
        window.clearTimeout(flipTimer)
        flipTimer = null
      }
      cards = buildDeck()
      flipped = []
      matched = new Set()
      moves = 0
      lock = false
      won = false
      setMoves()
      renderBest()
      setStatus('Flip a card to begin.')
      memoryGrid.replaceChildren()
      cards.forEach((card, index) => {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'arcade-memory-card'
        btn.dataset.memoryCard = String(index)
        btn.setAttribute('aria-label', 'Hidden stamp card')
        const inner = document.createElement('span')
        inner.className = 'arcade-memory-inner'
        const front = document.createElement('span')
        front.className = 'arcade-memory-face arcade-memory-front'
        front.setAttribute('aria-hidden', 'true')
        front.textContent = '?'
        const back = document.createElement('span')
        back.className = 'arcade-memory-face arcade-memory-back'
        back.setAttribute('aria-hidden', 'true')
        const flag = document.createElement('span')
        flag.className = 'arcade-memory-flag'
        flag.textContent = card.flag
        const name = document.createElement('span')
        name.className = 'arcade-memory-name'
        name.textContent = card.name
        back.append(flag, name)
        inner.append(front, back)
        btn.append(inner)
        btn.addEventListener('click', () => flipCard(index), { signal })
        memoryGrid.append(btn)
      })
    }

    restartBtn?.addEventListener('click', newDeck, { signal })
    copyBtn?.addEventListener(
      'click',
      () => {
        const text = won
          ? `Passport Match: cleared ${memoryPairs.length} pairs in ${moves} moves (best ${best}) — https://sadman.ca/arcade/`
          : `Passport Match: ${matched.size / 2} of ${memoryPairs.length} pairs matched in ${moves} moves`
        void copyWithFeedback(copyBtn, text)
      },
      { signal },
    )
    cleanups.push(() => {
      if (flipTimer !== null) window.clearTimeout(flipTimer)
    })
    newDeck()
  }

  // ── Game 5: Sadman Trivia ──
  const triviaRoot = root.querySelector<HTMLElement>('[data-game="trivia"]')
  const triviaPool = readJson<TriviaQuestion[]>('arcade-trivia-data', [])
  if (triviaRoot && triviaPool.length > 0) {
    const progressEl = triviaRoot.querySelector<HTMLElement>('[data-trivia-progress]')
    const questionEl = triviaRoot.querySelector<HTMLElement>('[data-trivia-question]')
    const optionsEl = triviaRoot.querySelector<HTMLElement>('[data-trivia-options]')
    const statusEl = triviaRoot.querySelector<HTMLElement>('[data-trivia-status]')
    const scoreEl = triviaRoot.querySelector<HTMLElement>('[data-trivia-score]')
    const bestEl = triviaRoot.querySelector<HTMLElement>('[data-trivia-best]')
    const nextBtn = triviaRoot.querySelector<HTMLButtonElement>('[data-trivia-next]')
    const restartBtn = triviaRoot.querySelector<HTMLButtonElement>('[data-trivia-restart]')
    const copyBtn = triviaRoot.querySelector<HTMLButtonElement>('[data-trivia-copy]')
    const KEY = 'sadman:arcade:trivia:v1'
    const ROUND = Math.min(5, triviaPool.length)
    let best = storageGet(KEY, 0)
    let round: TriviaQuestion[] = []
    let qIndex = 0
    let score = 0
    let locked = false
    let finished = false
    let lastResult = ''
    if (bestEl) bestEl.textContent = String(best)

    const shuffled = () => {
      const copy = [...triviaPool]
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
      }
      return copy
    }
    const updateScore = () => {
      if (scoreEl) scoreEl.textContent = String(score)
    }
    const setStatus = (text: string) => {
      if (statusEl) statusEl.textContent = text
    }

    const renderQuestion = () => {
      const q = round[qIndex]
      if (!q) return
      locked = false
      if (progressEl) progressEl.textContent = `Question ${qIndex + 1} of ${ROUND}`
      if (questionEl) questionEl.textContent = q.question
      if (nextBtn) nextBtn.hidden = true
      if (!optionsEl) return
      optionsEl.replaceChildren()
      q.options.forEach((option, index) => {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'arcade-trivia-option'
        btn.dataset.triviaOption = String(index)
        btn.textContent = option
        btn.addEventListener('click', () => answerQuestion(index), { signal })
        optionsEl.append(btn)
      })
      setStatus('Pick an answer.')
    }

    const finishRound = () => {
      finished = true
      lastResult = `Sadman Trivia: ${score} / ${ROUND}${best ? ` (best ${best})` : ''} — https://sadman.ca/arcade/`
      const isBest = score > best
      if (isBest) {
        best = score
        storageSet(KEY, best)
        if (bestEl) bestEl.textContent = String(best)
      }
      if (progressEl) progressEl.textContent = 'Round complete'
      if (questionEl) {
        questionEl.textContent = `You scored ${score} / ${ROUND}${isBest ? ' — new best!' : ''}`
      }
      if (optionsEl) optionsEl.replaceChildren()
      if (nextBtn) nextBtn.hidden = true
      setStatus(
        isBest
          ? 'New personal best! Hit Restart for a fresh set of questions.'
          : 'Hit Restart for a fresh set of questions.',
      )
    }

    const answerQuestion = (choice: number) => {
      if (locked || finished) return
      locked = true
      const q = round[qIndex]
      const correct = choice === q.answer
      if (correct) {
        score += 1
        updateScore()
      }
      if (optionsEl) {
        optionsEl.querySelectorAll<HTMLButtonElement>('[data-trivia-option]').forEach((btn) => {
          const index = Number(btn.dataset.triviaOption)
          btn.disabled = true
          if (index === q.answer) btn.classList.add('is-correct')
          else if (index === choice) btn.classList.add('is-wrong')
        })
      }
      setStatus(
        correct
          ? `Correct! ${q.note}`
          : `Not quite — the answer is “${q.options[q.answer]}”. ${q.note}`,
      )
      if (nextBtn) {
        nextBtn.hidden = false
        nextBtn.textContent = qIndex + 1 >= ROUND ? 'See score' : 'Next question'
      }
    }

    const startRound = () => {
      round = shuffled().slice(0, ROUND)
      qIndex = 0
      score = 0
      finished = false
      locked = false
      lastResult = ''
      updateScore()
      renderQuestion()
    }

    nextBtn?.addEventListener(
      'click',
      () => {
        if (!locked || finished) return
        if (qIndex + 1 >= ROUND) {
          finishRound()
          return
        }
        qIndex += 1
        renderQuestion()
      },
      { signal },
    )
    restartBtn?.addEventListener('click', startRound, { signal })
    copyBtn?.addEventListener(
      'click',
      () => {
        const text = finished
          ? lastResult
          : `Sadman Trivia: currently ${score} / ${ROUND} — https://sadman.ca/arcade/`
        void copyWithFeedback(copyBtn, text)
      },
      { signal },
    )
    startRound()
  }

  return () => {
    abort.abort()
    for (const cleanup of cleanups) cleanup()
    cleanups.length = 0
  }
}
