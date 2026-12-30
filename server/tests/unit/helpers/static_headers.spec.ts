import { test } from '@japa/runner'
import { join } from 'node:path'
import { staticFileHeaders } from '#helpers/static_headers'

const publicDir = join('/srv', 'app', 'public')
const policy = "default-src 'self'"

test.group('static file headers', () => {
  test('gives the SPA document the security headers and no stale copy', ({ assert }) => {
    const headers = staticFileHeaders(join(publicDir, 'index.html'), policy)

    assert.deepEqual(headers, {
      'Content-Security-Policy': policy,
      'X-Frame-Options': 'DENY',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    })
  })

  test('caches the hashed build assets for good', ({ assert }) => {
    const headers = staticFileHeaders(join(publicDir, 'assets', 'index-DenUOL4q.js'), policy)

    assert.deepEqual(headers, { 'Cache-Control': 'public, max-age=31536000, immutable' })
  })

  test('revalidates the service worker and the manifests', ({ assert }) => {
    assert.deepEqual(staticFileHeaders(join(publicDir, 'sw.js'), policy), {
      'Cache-Control': 'no-cache',
    })
    for (const manifest of ['manifest.webmanifest', 'manifest.fr.webmanifest']) {
      assert.deepEqual(staticFileHeaders(join(publicDir, manifest), policy), {
        'Cache-Control': 'no-cache',
      })
    }
  })

  test('adds nothing to the other files', ({ assert }) => {
    assert.deepEqual(staticFileHeaders(join(publicDir, 'favicon.svg'), policy), {})
    assert.deepEqual(staticFileHeaders(join(publicDir, 'assets.js'), policy), {})
  })
})
