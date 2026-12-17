// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

/**
 * The editor (CodeMirror) is loaded on demand: the plugins' API (#211) must
 * not pull it into the app's first bundle, the web's included. Follows the
 * static imports from main.ts (type-only and dynamic imports left aside)
 * and lists the CodeMirror modules reached.
 */
const src = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const staticImport = /^(?:import|export)\s+(?!type\b)(?:[\s\S]*?\s+from\s+)?'([^']+)'/gm

function resolveLocal(from: string, specifier: string): string | null {
  const base = specifier.startsWith('@/')
    ? resolve(src, specifier.slice(2))
    : resolve(dirname(from), specifier)
  const candidates = [base, `${base}.ts`, `${base}/index.ts`]
  return candidates.find((candidate) => candidate.match(/\.(ts|vue)$/) && existsSync(candidate)) ?? null
}

function reachedPackages(entry: string): Set<string> {
  const seen = new Set<string>()
  const packages = new Set<string>()
  const queue = [entry]
  while (queue.length > 0) {
    const file = queue.pop() as string
    if (seen.has(file)) continue
    seen.add(file)
    for (const [, specifier] of readFileSync(file, 'utf8').matchAll(staticImport)) {
      if (!specifier) continue
      const local = specifier.startsWith('.') || specifier.startsWith('@/')
      if (!local) packages.add(specifier)
      const next = local ? resolveLocal(file, specifier) : null
      if (next) queue.push(next)
    }
  }
  return packages
}

test("keeps CodeMirror out of the app's first bundle", () => {
  const codemirror = [...reachedPackages(resolve(src, 'main.ts'))].filter((name) =>
    name.startsWith('@codemirror/')
  )

  expect(codemirror).toEqual([])
})
