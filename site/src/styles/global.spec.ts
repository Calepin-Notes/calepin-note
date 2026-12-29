import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// The scenes run on one 12 s clock (`.loop` in global.css): elements appear at
// their `--at`, and everything fades out from 10.8 s.
const css = readFileSync(new URL('./global.css', import.meta.url), 'utf8')
const scenesDirectory = new URL('../components/scenes/', import.meta.url)
const scenes = readdirSync(scenesDirectory).map((name) => ({
  name,
  source: readFileSync(new URL(name, scenesDirectory), 'utf8'),
}))
// What each timed class sets, as the prefixes of the Tailwind utilities that would override it.
const overriddenBy: Record<string, string[]> = {
  appear: ['opacity', 'translate'],
  type: ['clip', 'opacity'],
  'slide-in': ['max-h', 'opacity', 'scale'],
  flash: ['bg'],
  'phase-1': ['opacity'],
  'phase-2': ['opacity'],
  'phase-3': ['opacity'],
  travel: ['left', 'opacity'],
  'palette-pick': ['translate'],
  press: ['translate', 'shadow'],
  'switch-on': ['bg'],
  'switch-knob': ['translate'],
}
const typingSeconds = 1.1
const fadeStart = 10.8

test('declares the timed classes in the components layer, below the utilities that set their start', () => {
  const layer = css.slice(css.indexOf('@layer components {'))
  for (const name of Object.keys(overriddenBy)) {
    expect(layer, name).toMatch(new RegExp(`\\n  \\.${name} \\{`))
    expect(css.indexOf(`.${name} {`), name).toBeGreaterThan(css.indexOf('@layer components {'))
  }
})

test('rests the clock past the end of the cycle, so a stopped clock shows every final state', () => {
  const initial = Number(/@property --t \{[^}]*initial-value: ([\d.]+);/.exec(css)?.[1])
  expect(initial).toBeGreaterThan(12)
  expect(css).toMatch(/@property --fade \{[^}]*initial-value: 1;/)
})

test('starts every timed element early enough to finish before the cycle fades', () => {
  for (const { name, source } of scenes) {
    for (const [, start] of source.matchAll(/\[--at:([\d.]+)\]/g)) {
      expect(Number(start) + typingSeconds, `${name} [--at:${start}]`).toBeLessThan(fadeStart)
    }
  }
})

test('keeps Tailwind utilities that would override the clock off the timed elements', () => {
  for (const { name, source } of scenes) {
    for (const line of source.split('\n')) {
      for (const [timed, prefixes] of Object.entries(overriddenBy)) {
        if (!new RegExp(`(^|[\\s'"])${timed}([\\s'"]|$)`).test(line)) continue
        expect(line, `${name}: .${timed}`).not.toMatch(new RegExp(`(^|[\\s'"])-?(${prefixes.join('|')})-`))
      }
    }
  }
})

test('types in whole steps, so a finished line is shown to its end', () => {
  const typing = /\.type \{[^}]*--in: ([^;]+);/.exec(css)?.[1] ?? ''
  expect(typing).toMatch(/round\(down, .+ \* 25, 1\) \/ 25/)
})

test('uses no animation delay any more: a delay would offset an element from the shared clock', () => {
  for (const { name, source } of scenes) expect(source, name).not.toContain('animation-delay')
})

// shared/src/brand.spec.ts checks both tokens at 3:1 in every theme.
test('draws the focus ring in accent-strong, and in page on the accent-strong band', () => {
  expect(css).toMatch(/:focus-visible \{\s*outline: 3px solid var\(--color-accent-strong\);/)
  expect(css).toMatch(/\.bg-accent-strong :focus-visible \{\s*outline-color: var\(--color-page\);/)
})

test('pauses every endless animation of the site', () => {
  const paused = css.slice(css.indexOf(':root:has(#motion-paused:checked)'), css.indexOf('@media (prefers-reduced-motion'))
  const endless = [...css.matchAll(/\.([\w-]+) \{[^{}]*animation: [^;]*\binfinite\b/g)].map(([, name]) => name)
  const components = readdirSync(new URL('../components/', import.meta.url), { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.astro'))
    .map((path) => readFileSync(new URL(`../components/${path}`, import.meta.url), 'utf8'))
  // Tailwind's own (`animate-ping`, `animate-pulse`…) never end either.
  const fromTailwind = components.flatMap((source) => source.match(/\banimate-[a-z]+/g) ?? [])

  expect(endless).toEqual(['loop', 'caret', 'drift', 'drift-reverse'])
  for (const name of [...endless, ...fromTailwind]) expect(paused, name).toMatch(new RegExp(`\\.${name}[,\\s]`))
})
