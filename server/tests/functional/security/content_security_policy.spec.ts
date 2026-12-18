import { test } from '@japa/runner'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'
import { contentSecurityPolicy, serializeContentSecurityPolicy } from '@calepin/shared'
import { appContentSecurityPolicy } from '#config/shield'

/** A document of the SPA build, served by the static middleware like `index.html`. */
const staticDocument = 'csp-test-document.html'

test.group('Content-Security-Policy', (group) => {
  group.setup(async () => {
    await mkdir(app.publicPath(), { recursive: true })
    await writeFile(app.publicPath(staticDocument), '<!doctype html><div id="app"></div>')
    return () => rm(app.publicPath(staticDocument), { force: true })
  })

  test('is the shared policy of the web app', ({ assert }) => {
    assert.deepEqual(appContentSecurityPolicy, contentSecurityPolicy())
  })

  test('is set on a page of the SPA served by the router', async ({ client }) => {
    const response = await client.get('/settings')

    response.assertHeader(
      'content-security-policy',
      serializeContentSecurityPolicy(appContentSecurityPolicy)
    )
  })

  test('is set on the static SPA document, with the other security headers', async ({ client }) => {
    const response = await client.get(`/${staticDocument}`)

    response.assertStatus(200)
    response.assertHeader(
      'content-security-policy',
      serializeContentSecurityPolicy(appContentSecurityPolicy)
    )
    response.assertHeader('x-frame-options', 'DENY')
    response.assertHeader('x-content-type-options', 'nosniff')
    response.assertHeader('cache-control', 'no-cache')
  })
})
