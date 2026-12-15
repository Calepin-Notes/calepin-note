// macOS app icons follow Apple's grid: on a 1024 canvas the tile is 824
// wide, centred, with a transparent margin around it. The logo kit tile is
// full-bleed, so used as is it looks bigger than every other Dock icon.
// The tile is embedded unchanged (no redrawing), only scaled into the grid.

export const MACOS_CANVAS = 1024
export const MACOS_TILE = 824

/**
 * Wraps a full-bleed square SVG tile in a transparent 1024 canvas with the
 * tile at Apple's 824 size, centred.
 * @param {string} tileSvg
 * @returns {string}
 */
export function macosGridSvg(tileSvg) {
  const offset = (MACOS_CANVAS - MACOS_TILE) / 2
  const href = `data:image/svg+xml;base64,${Buffer.from(tileSvg, 'utf8').toString('base64')}`
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MACOS_CANVAS} ${MACOS_CANVAS}" ` +
    `width="${MACOS_CANVAS}" height="${MACOS_CANVAS}">` +
    `<image x="${offset}" y="${offset}" width="${MACOS_TILE}" height="${MACOS_TILE}" href="${href}"/>` +
    `</svg>\n`
  )
}
