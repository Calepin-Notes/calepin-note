import { vi } from 'vitest'

/**
 * A fake `matchMedia` for a screen of a given width (CSS pixels, 16px per
 * rem) and pointer, whose answers change live with `resize`, like a window
 * resized or a tablet turned. Understands `(min-width: <n>rem)` and
 * `(pointer: coarse)`; any other query does not match.
 */
export interface FakeScreen {
  resize: (width: number) => void
}

class FakeMediaQuery extends EventTarget {
  constructor(
    public readonly media: string,
    private readonly evaluate: () => boolean
  ) {
    super()
  }

  get matches(): boolean {
    return this.evaluate()
  }
}

function matcher(query: string, state: { width: number; coarse: boolean }): () => boolean {
  const minWidth = /^\(min-width: ([\d.]+)rem\)$/.exec(query)
  if (minWidth) return () => state.width >= Number(minWidth[1]) * 16
  if (query === '(pointer: coarse)') return () => state.coarse
  return () => false
}

export function stubScreen(width: number, options: { coarse?: boolean } = {}): FakeScreen {
  const state = { width, coarse: options.coarse ?? false }
  const queries: FakeMediaQuery[] = []
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => {
      const media = new FakeMediaQuery(query, matcher(query, state))
      queries.push(media)
      return media
    })
  )
  return {
    resize(next) {
      const before = queries.map((media) => media.matches)
      state.width = next
      queries
        .filter((media, index) => media.matches !== before[index])
        .map((media) => media.dispatchEvent(Object.assign(new Event('change'), { matches: media.matches })))
    },
  }
}
