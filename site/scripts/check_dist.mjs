// Run after `astro build`: the built site must hold to the Content-Security-Policy
// Caddy gives it (docker/Caddyfile): no script, no inline style, no `data:` URL.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** What breaks the policy in one HTML or CSS file. */
export function policyViolations(name, content) {
  const found = []
  if (content.includes('data:')) found.push('a data: URL')
  if (name.endsWith('.html')) {
    if (/<script\b/i.test(content)) found.push('a script')
    if (/<style\b/i.test(content)) found.push('a <style> element')
    if (/\sstyle=/i.test(content)) found.push('a style attribute')
  }
  return found
}

function filesOf(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesOf(join(directory, entry.name)) : [join(directory, entry.name)]
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL('../dist', import.meta.url))
  const problems = filesOf(dist)
    .filter((file) => /\.(html|css)$/.test(file))
    .flatMap((file) => policyViolations(file, readFileSync(file, 'utf8')).map((what) => `${file}: ${what}`))
  if (problems.length > 0) {
    console.error(`The built site breaks its Content-Security-Policy:\n${problems.join('\n')}`)
    process.exit(1)
  }
}
