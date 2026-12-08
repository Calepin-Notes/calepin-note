import { test } from '@japa/runner'
import User from '#models/user'
import { setupHttpGroup } from '#tests/utils/http'

/**
 * JSON bodies are no longer trimmed by the body parser (sync contents must
 * round-trip exactly). Decision: a password is taken verbatim, spaces
 * included, at registration and at login alike; e-mails are trimmed by
 * their validator; an empty `locale` is not a locale (422).
 */
test.group('Auth input whitespace', (group) => {
  setupHttpGroup(group)

  const spacedPassword = '  a long password with spaces  '

  test('a password with surrounding spaces logs in when typed exactly the same', async ({
    client,
  }) => {
    await client
      .post('/api/auth/register')
      .json({ email: 'spaces@example.test', password: spacedPassword })

    const response = await client
      .post('/api/auth/login')
      .json({ email: 'spaces@example.test', password: spacedPassword })

    response.assertStatus(200)
  })

  test('the same password without its spaces is refused', async ({ client }) => {
    await client
      .post('/api/auth/register')
      .json({ email: 'spaces@example.test', password: spacedPassword })

    const response = await client
      .post('/api/auth/login')
      .json({ email: 'spaces@example.test', password: spacedPassword.trim() })

    response.assertStatus(400)
    response.assertBodyContains({ code: 'E_INVALID_CREDENTIALS' })
  })

  test('e-mail addresses are still trimmed, at registration and login', async ({
    client,
    assert,
  }) => {
    await client
      .post('/api/auth/register')
      .json({ email: '  trim@example.test ', password: 'a-long-password' })

    const response = await client
      .post('/api/auth/login')
      .json({ email: ' trim@example.test  ', password: 'a-long-password' })

    response.assertStatus(200)
    assert.isNotNull(await User.findBy('email', 'trim@example.test'))
  })

  test('an empty locale is refused instead of being ignored', async ({ client, assert }) => {
    // Sent as a raw client would: the typed route contract forbids it.
    const payload = { email: 'locale@example.test', password: 'a-long-password', locale: '' }

    const response = await client.post('/api/auth/register').json(payload as never)

    response.assertStatus(422)
    response.assertBodyContains({ errors: [{ field: 'locale' }] })
    assert.isNull(await User.findBy('email', 'locale@example.test'))
  })
})
