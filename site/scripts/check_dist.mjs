// Run after `astro build`: the built site must hold to the Content-Security-Policy
// Caddy gives it (docker/Caddyfile): scripts from the site's own files only,
// no inline script or style, no `data:` URL.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** What breaks the policy in one HTML or CSS file. */
export function policyViolations(name, content) {
  const found = []
  if (content.includes('data:')) found.push('a data: URL')
  if (name.endsWith('.html')) {
    // One leading slash: `//host/a.js` is another site.
    const scripts = [...content.matchAll(/<script\b([^>]*)>([^<]*)/gi)]
    if (scripts.some(([, attributes, body]) => !/\ssrc="\/(?!\/)/i.test(attributes) || body.trim() !== '')) {
      found.push('a script that is not a file of the site')
    }
    if (/<[^>]+\son[a-z]+=/i.test(content)) found.push('an event handler attribute')
    if (/<style\b/i.test(content)) found.push('a <style> element')
    if (/\sstyle=/i.test(content)) found.push('a style attribute')
  }
  return found
}

/**
 * Timing classes (`[--at:1.6]`) used in the pages that the stylesheets do not
 * define: those elements would all start at 0 (`src/styles/global.css`).
 */
export function missingTimings(html, css) {
  const used = new Set([...html.matchAll(/\[--at:([\d.]+)\]/g)].map((match) => match[1]))
  // The minifier drops a leading zero: `[--at:0.9]` becomes `--at:.9`.
  const defined = new Set([...css.matchAll(/--at:([\d.]+)/g)].map((match) => Number(match[1])))
  return [...used].filter((value) => !defined.has(Number(value)))
}

function filesOf(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesOf(join(directory, entry.name)) : [join(directory, entry.name)]
  )
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = fileURLToPath(new URL('../dist', import.meta.url))
  const files = filesOf(dist).filter((file) => /\.(html|css)$/.test(file))
  const problems = files.flatMap((file) =>
    policyViolations(file, readFileSync(file, 'utf8')).map((what) => `${file}: ${what}`)
  )
  if (problems.length > 0) {
    console.error(`The built site breaks its Content-Security-Policy:\n${problems.join('\n')}`)
    process.exit(1)
  }
  const read = (extension) => files.filter((file) => file.endsWith(extension)).map((file) => readFileSync(file, 'utf8')).join('\n')
  const missing = missingTimings(read('.html'), read('.css'))
  if (missing.length > 0) {
    console.error(`No CSS rule for the timing classes ${missing.map((value) => `[--at:${value}]`).join(', ')}`)
    process.exit(1)
  }
}
