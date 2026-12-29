// @vitest-environment node
import { expect, test } from 'vitest'
import { desktopSideBySide } from '../src/helpers/layout.ts'
import { desktopBreakpointPlugin } from './desktop_breakpoint'

type Transform = (code: string, id: string) => { code: string } | null
const transform = desktopBreakpointPlugin().transform as unknown as Transform

test('gives the stylesheet of the app the breakpoint the scripts follow', () => {
  const result = transform("@import 'tailwindcss';", '/repo/web/src/styles/main.css')

  expect(result?.code).toContain("@import 'tailwindcss';")
  expect(result?.code).toContain(`--breakpoint-md: ${desktopSideBySide};`)
})

test('leaves every other file alone', () => {
  expect(transform('', '/repo/web/src/styles/brand.generated.css')).toBeNull()
  expect(transform('', '/repo/web/src/main.ts')).toBeNull()
})
