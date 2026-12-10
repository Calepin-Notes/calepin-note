import { test } from '@japa/runner'
import {
  isHttpUrl,
  parseFetchableUrl,
  redirectTarget,
  urlHostname,
  urlPort,
} from '#helpers/outbound_url'

test.group('helpers / outbound_url / isHttpUrl', () => {
  test('accepts {$self}')
    .with([
      'http://example.com',
      'https://example.com/a?b=c#d',
      'HTTPS://EXAMPLE.COM',
      'http://[::1]:8080/',
    ])
    .run(({ assert }, value) => {
      assert.isTrue(isHttpUrl(value))
    })

  test('refuses "{$self}"')
    .with([
      '',
      'example.com',
      '/relative',
      'ftp://example.com',
      'file:///etc/passwd',
      'javascript:alert(1)',
      'data:text/html,<title>x</title>',
      'gopher://example.com',
      'http://',
      'https://exa mple.com',
    ])
    .run(({ assert }, value) => {
      assert.isFalse(isHttpUrl(value))
    })
})

test.group('helpers / outbound_url / parseFetchableUrl', () => {
  test('parses an http or https URL', ({ assert }) => {
    assert.equal(parseFetchableUrl('https://example.com/a?b=c')?.href, 'https://example.com/a?b=c')
    assert.equal(parseFetchableUrl('http://example.com')?.href, 'http://example.com/')
  })

  test('refuses credentials in the URL', ({ assert }) => {
    assert.isNull(parseFetchableUrl('https://user:secret@example.com/'))
    assert.isNull(parseFetchableUrl('https://user@example.com/'))
    assert.isNull(parseFetchableUrl('https://:secret@example.com/'))
  })

  test('refuses other schemes and unparsable values', ({ assert }) => {
    assert.isNull(parseFetchableUrl('ftp://example.com'))
    assert.isNull(parseFetchableUrl('file:///etc/passwd'))
    assert.isNull(parseFetchableUrl('not a url'))
  })
})

test.group('helpers / outbound_url / urlHostname and urlPort', () => {
  test('strips the brackets of an IPv6 literal', ({ assert }) => {
    assert.equal(urlHostname(new URL('http://[::1]/')), '::1')
  })

  test('strips the trailing dot of a fully qualified name', ({ assert }) => {
    assert.equal(urlHostname(new URL('http://localhost./')), 'localhost')
  })

  test('reads numeric host forms as the dotted address they mean', ({ assert }) => {
    assert.equal(urlHostname(new URL('http://2130706433/')), '127.0.0.1')
    assert.equal(urlHostname(new URL('http://0x7f.1/')), '127.0.0.1')
    assert.equal(urlHostname(new URL('http://0177.0.0.1/')), '127.0.0.1')
  })

  test('gives the default port of the scheme', ({ assert }) => {
    assert.equal(urlPort(new URL('http://example.com/')), 80)
    assert.equal(urlPort(new URL('https://example.com/')), 443)
    assert.equal(urlPort(new URL('https://example.com:443/')), 443)
  })

  test('gives an explicit port', ({ assert }) => {
    assert.equal(urlPort(new URL('http://example.com:8080/')), 8080)
    assert.equal(urlPort(new URL('https://example.com:80/')), 80)
  })
})

test.group('helpers / outbound_url / redirectTarget', () => {
  const from = new URL('https://example.com/a/b')

  test('resolves the location of status {$self}')
    .with([301, 302, 303, 307, 308])
    .run(({ assert }, status) => {
      assert.equal(redirectTarget(status, '/c', from)?.href, 'https://example.com/c')
    })

  test('keeps an absolute location', ({ assert }) => {
    assert.equal(redirectTarget(302, 'http://other.test/x', from)?.href, 'http://other.test/x')
  })

  test('answers null when the status is not a redirection', ({ assert }) => {
    assert.isNull(redirectTarget(200, '/c', from))
    assert.isNull(redirectTarget(304, '/c', from))
    assert.isNull(redirectTarget(300, '/c', from))
  })

  test('answers null without a location', ({ assert }) => {
    assert.isNull(redirectTarget(302, undefined, from))
    assert.isNull(redirectTarget(302, '', from))
  })

  test('answers null when the location cannot be fetched', ({ assert }) => {
    assert.isNull(redirectTarget(302, 'file:///etc/passwd', from))
    assert.isNull(redirectTarget(302, 'https://user:pw@other.test/', from))
    assert.isNull(redirectTarget(302, 'http://[bad', from))
  })
})
