import { beforeEach, expect, test } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { usePaletteStore } from './palette'

beforeEach(() => setActivePinia(createPinia()))

test('opens with an optional starting query and closes', () => {
  const palette = usePaletteStore()

  palette.show('>')
  expect(palette.open).toBe(true)
  expect(palette.initialQuery).toBe('>')

  palette.close()
  expect(palette.open).toBe(false)
})

test('opens with an empty query by default', () => {
  const palette = usePaletteStore()
  palette.show('#')
  palette.show()
  expect(palette.initialQuery).toBe('')
})
