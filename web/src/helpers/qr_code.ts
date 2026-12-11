/** Modules of a QR code as the `qrcode` package gives them: `size` × `size`, row by row. */
export interface QrModules {
  size: number
  data: ArrayLike<number | boolean>
}

/** What an `<svg>` needs to draw a QR code: its square view box side and the dark modules' path. */
export interface QrDrawing {
  side: number
  path: string
}

/**
 * Light modules to keep around a QR code so scanners find it (the standard
 * asks for four), whatever surrounds the picture.
 */
export const qrQuietZone = 4

/**
 * Path of the dark modules, one unit per module, each run of dark modules
 * of a row drawn as one rectangle, inside a quiet zone of `margin` modules.
 */
export function qrDrawing(modules: QrModules, margin: number = qrQuietZone): QrDrawing {
  const { size, data } = modules
  const parts: string[] = []
  for (let row = 0; row < size; row += 1) {
    let start = -1
    for (let column = 0; column <= size; column += 1) {
      const dark = column < size && Boolean(data[row * size + column])
      if (dark && start < 0) start = column
      if (dark || start < 0) continue
      parts.push(`M${start + margin} ${row + margin}h${column - start}v1h-${column - start}z`)
      start = -1
    }
  }
  return { side: size + margin * 2, path: parts.join('') }
}

/**
 * A scanner needs dark modules on a light ground, whatever the color theme
 * of the app (a dark theme must not invert the picture): plain black and
 * white, on purpose outside the brand tokens.
 */
export const qrColors = { dark: '#000000', light: '#FFFFFF' } as const
