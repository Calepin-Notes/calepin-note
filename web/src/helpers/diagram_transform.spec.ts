import { expect, test } from 'vitest'
import {
  diagramKeyChange,
  identityTransform,
  panBy,
  parseTransform,
  serializeTransform,
  transformCss,
  zoomBy,
} from './diagram_transform'

test('zooms within bounds', () => {
  expect(zoomBy(identityTransform, 1.25).scale).toBe(1.25)
  expect(zoomBy({ scale: 7, x: 0, y: 0 }, 2).scale).toBe(8)
  expect(zoomBy({ scale: 0.3, x: 0, y: 0 }, 0.5).scale).toBe(0.25)
})

test('pans by an offset', () => {
  expect(panBy({ scale: 2, x: 1, y: 1 }, 10, -5)).toEqual({ scale: 2, x: 11, y: -4 })
})

test('builds the CSS transform', () => {
  expect(transformCss({ scale: 2, x: 3, y: 4 })).toBe('translate(3px, 4px) scale(2)')
})

test('round-trips through a data attribute and rejects garbage', () => {
  expect(parseTransform(serializeTransform({ scale: 1.5, x: -2, y: 7 }))).toEqual({ scale: 1.5, x: -2, y: 7 })
  expect(parseTransform(undefined)).toEqual(identityTransform)
  expect(parseTransform('a,b')).toEqual(identityTransform)
})

test('arrows move the view, plus and minus zoom, zero puts back', () => {
  const start = { scale: 1, x: 0, y: 0 }
  const after = (key: string) => diagramKeyChange({ key })?.(start)

  expect(after('ArrowRight')).toEqual({ scale: 1, x: -40, y: 0 })
  expect(after('ArrowLeft')).toEqual({ scale: 1, x: 40, y: 0 })
  expect(after('ArrowDown')).toEqual({ scale: 1, x: 0, y: -40 })
  expect(after('ArrowUp')).toEqual({ scale: 1, x: 0, y: 40 })
  expect(after('+')?.scale).toBe(1.25)
  expect(after('=')?.scale).toBe(1.25)
  expect(after('-')?.scale).toBe(0.8)
  expect(diagramKeyChange({ key: '0' })?.({ scale: 3, x: 5, y: 6 })).toEqual(identityTransform)
})

test('leaves other keys and the zoom of the browser alone', () => {
  expect(diagramKeyChange({ key: 'Tab' })).toBeNull()
  expect(diagramKeyChange({ key: '+', ctrlKey: true })).toBeNull()
  expect(diagramKeyChange({ key: '0', metaKey: true })).toBeNull()
  expect(diagramKeyChange({ key: 'ArrowLeft', altKey: true })).toBeNull()
})
