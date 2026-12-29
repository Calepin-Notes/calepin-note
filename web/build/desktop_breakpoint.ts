import type { Plugin } from 'vite'
import { desktopSideBySide } from '../src/helpers/layout.ts'

/** The stylesheet that imports Tailwind. */
const ENTRY = /\/src\/styles\/main\.css$/

/**
 * Desktop build only (issue #339): Tailwind's `md` breakpoint, where the
 * columns sit side by side, starts at 600px instead of 768px. A window of
 * that width on a computer is not a phone. The scripts follow the same width
 * (`useScreen`); the web build keeps Tailwind's default.
 */
export function desktopBreakpointPlugin(): Plugin {
  return {
    name: 'calepin-desktop-breakpoint',
    // Before the Tailwind plugin, which compiles this file.
    enforce: 'pre',
    transform(code, id) {
      if (!ENTRY.test(id.split('?')[0] ?? id)) return null
      return { code: `${code}\n@theme {\n  --breakpoint-md: ${desktopSideBySide};\n}\n`, map: null }
    },
  }
}
