// scripts/check-site.sh against a local HTTP server standing for the marketing site.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('./check-site.sh', import.meta.url))
const page = '<!doctype html><html lang="en"><body>Calepin</body></html>'

/** Runs the check against `handler`; no retry, so that failures are immediate. */
async function check(t, handler) {
  const languages = []
  const server = createServer((request, response) => {
    if (request.url === '/') languages.push(request.headers['accept-language'])
    handler(request, response)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const child = spawn('sh', [script, `http://127.0.0.1:${server.address().port}/`], {
    env: { ...process.env, CHECK_RETRIES: '0', no_proxy: '127.0.0.1' },
  })
  let stderr = ''
  child.stderr.on('data', (chunk) => (stderr += chunk))
  const [status] = await once(child, 'close')
  return { status, stderr, languages }
}

test('passes when the home page answers English and French browsers', async (t) => {
  const { status, stderr, languages } = await check(t, (_request, response) => response.end(page))

  assert.equal(status, 0, stderr)
  assert.deepEqual(languages, ['en-US,en;q=0.9', 'fr-FR,fr;q=0.9'])
})

test('follows a redirect to a page that exists', async (t) => {
  const { status, stderr } = await check(t, (request, response) => {
    if (request.url === '/') response.writeHead(302, { location: '/home/' }).end()
    else response.end(page)
  })

  assert.equal(status, 0, stderr)
})

// v0.3.0: the earlier Caddyfile sent English browsers to /en/, which was gone.
test('fails when only English browsers are redirected to a missing page', async (t) => {
  const { status, stderr } = await check(t, (request, response) => {
    if (request.url === '/en/') response.writeHead(404).end()
    else if (request.headers['accept-language'].startsWith('en')) response.writeHead(302, { location: '/en/' }).end()
    else response.end(page)
  })

  assert.notEqual(status, 0)
  assert.match(stderr, /does not answer a browser in en-US/)
})

test('fails on an empty page', async (t) => {
  const { status, stderr } = await check(t, (_request, response) => response.end())

  assert.notEqual(status, 0)
  assert.match(stderr, /without an HTML page/)
})

test('the release workflow checks the site after the deployment', () => {
  const workflow = readFileSync(new URL('../.github/workflows/release.yml', import.meta.url), 'utf8')

  assert.match(workflow, /sh scripts\/check-site\.sh "https:\/\/\$SITE_DOMAIN"/)
})
