import { test } from '@japa/runner'
import { appLink } from '#helpers/urls'

test.group('helpers / urls', () => {
  test('joins base url, path and encoded query parameters', ({ assert }) => {
    assert.equal(
      appLink('https://calepin.test', '/verify-email', { token: 'a+b/c' }),
      'https://calepin.test/verify-email?token=a%2Bb%2Fc'
    )
  })

  test('keeps a base path when present', ({ assert }) => {
    assert.equal(appLink('https://host.test/app/', 'reset'), 'https://host.test/app/reset')
  })
})
