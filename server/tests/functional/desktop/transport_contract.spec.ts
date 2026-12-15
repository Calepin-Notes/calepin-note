import { test } from '@japa/runner'
import { setupHttpGroup } from '#tests/utils/http'
import { DesktopClient, enableCsrf } from '#tests/utils/desktop_client'
import { DEFAULT_TEST_PASSWORD, UserFactory } from '#database/factories/user_factory'

/**
 * The desktop app bundles the SPA and sends its requests from the Rust
 * side: session cookie and CSRF must work for it exactly as for the web
 * app, without opening the API to cross-origin pages.
 */
test.group('Desktop app: session and CSRF contract', (group) => {
  setupHttpGroup(group)
  enableCsrf(group)

  test('hands the CSRF cookie to a signed-out client on a plain read', async ({ assert }) => {
    const desktop = new DesktopClient()

    const response = await desktop.get('/api/auth/me')

    assert.equal(response.status, 401)
    assert.isString(desktop.xsrfToken)
  })

  test('logs in and stays signed in with the cookie jar and the CSRF header', async ({
    assert,
  }) => {
    const user = await UserFactory.create()
    const desktop = new DesktopClient()
    await desktop.get('/api/auth/me')

    const login = await desktop.post('/api/auth/login', {
      email: user.email,
      password: DEFAULT_TEST_PASSWORD,
    })
    const me = await desktop.get('/api/auth/me')

    assert.equal(login.status, 200)
    assert.equal(me.status, 200)
    assert.containsSubset(await me.json(), { data: { email: user.email } })
  })

  test('accepts a state-changing request of the signed-in client', async ({ assert }) => {
    const user = await UserFactory.create()
    const desktop = new DesktopClient()
    await desktop.get('/api/auth/me')
    await desktop.post('/api/auth/login', { email: user.email, password: DEFAULT_TEST_PASSWORD })

    const logout = await desktop.post('/api/auth/logout', {})
    const me = await desktop.get('/api/auth/me')

    assert.equal(logout.status, 204)
    assert.equal(me.status, 401)
  })

  test('refuses a state-changing request without the CSRF header', async ({ assert }) => {
    const user = await UserFactory.create()
    const desktop = new DesktopClient()
    await desktop.get('/api/auth/me')

    const login = await desktop.post(
      '/api/auth/login',
      { email: user.email, password: DEFAULT_TEST_PASSWORD },
      { csrf: false }
    )
    const me = await desktop.get('/api/auth/me')

    assert.equal(login.status, 403)
    assert.containsSubset(await login.json(), { code: 'E_BAD_CSRF_TOKEN' })
    assert.equal(me.status, 401)
  })

  test('hands a fresh CSRF token with the refusal of a stale one', async ({ assert }) => {
    const user = await UserFactory.create()
    const desktop = new DesktopClient()
    await desktop.get('/api/auth/me')
    const stale = desktop.xsrfToken
    desktop.forgetSession()
    await desktop.get('/api/auth/me')
    desktop.useXsrfToken(stale)

    const refused = await desktop.post('/api/auth/login', {
      email: user.email,
      password: DEFAULT_TEST_PASSWORD,
    })
    const retried = await desktop.post('/api/auth/login', {
      email: user.email,
      password: DEFAULT_TEST_PASSWORD,
    })

    assert.equal(refused.status, 403)
    assert.notEqual(desktop.xsrfToken, stale)
    assert.equal(retried.status, 200)
  })

  test('signs in again after signing out, in the same run of the app', async ({ assert }) => {
    const user = await UserFactory.create()
    const desktop = new DesktopClient()
    await desktop.get('/api/auth/me')
    await desktop.post('/api/auth/login', { email: user.email, password: DEFAULT_TEST_PASSWORD })
    await desktop.post('/api/auth/logout', {})

    const login = await desktop.post('/api/auth/login', {
      email: user.email,
      password: DEFAULT_TEST_PASSWORD,
    })
    const me = await desktop.get('/api/auth/me')

    assert.equal(login.status, 200)
    assert.equal(me.status, 200)
  })

  test('grants no cross-origin access to the origin of the desktop webview', async ({ assert }) => {
    const user = await UserFactory.create()
    const desktop = new DesktopClient()
    const read = await desktop.get('/api/auth/me')

    const write = await desktop.post('/api/auth/login', {
      email: user.email,
      password: DEFAULT_TEST_PASSWORD,
    })

    assert.isNull(read.headers.get('access-control-allow-origin'))
    assert.equal(write.status, 200)
    assert.isNull(write.headers.get('access-control-allow-origin'))
  })
})
