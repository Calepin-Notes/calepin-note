import { expect, test } from 'vitest'
import { qrDrawing, qrQuietZone } from './qr_code'

test('draws each run of dark modules of a row as one rectangle inside the quiet zone', () => {
  const modules = { size: 3, data: [1, 1, 0, 0, 0, 0, 1, 0, 1] }

  const drawing = qrDrawing(modules, 2)

  expect(drawing.side).toBe(7)
  expect(drawing.path).toBe('M2 2h2v1h-2zM2 4h1v1h-1zM4 4h1v1h-1z')
})

test('keeps the standard quiet zone by default', () => {
  const drawing = qrDrawing({ size: 1, data: [true] })

  expect(drawing.side).toBe(1 + qrQuietZone * 2)
  expect(drawing.path).toBe('M4 4h1v1h-1z')
})

test('draws nothing for an empty code', () => {
  expect(qrDrawing({ size: 0, data: [] })).toEqual({ side: qrQuietZone * 2, path: '' })
  expect(qrDrawing({ size: 2, data: [0, 0, 0, 0] }, 1).path).toBe('')
})
