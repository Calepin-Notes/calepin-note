import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MACOS_CANVAS, MACOS_TILE, macosGridSvg } from './icon_grid.mjs'

const TILE = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64"/></svg>'

test('uses a 1024 canvas', () => {
  const svg = macosGridSvg(TILE)

  assert.match(svg, /viewBox="0 0 1024 1024"/)
  assert.equal(MACOS_CANVAS, 1024)
})

test('places the tile at 824, centred with a 100 margin', () => {
  const svg = macosGridSvg(TILE)

  assert.equal(MACOS_TILE, 824)
  assert.match(svg, /<image x="100" y="100" width="824" height="824"/)
})

test('embeds the tile unchanged', () => {
  const svg = macosGridSvg(TILE)

  const [, base64] = svg.match(/href="data:image\/svg\+xml;base64,([^"]+)"/) ?? []
  assert.equal(Buffer.from(base64, 'base64').toString('utf8'), TILE)
})
