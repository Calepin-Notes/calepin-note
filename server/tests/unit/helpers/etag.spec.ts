import { test } from '@japa/runner'
import { etagOf, matchesEtag } from '#helpers/etag'

test.group('etag', () => {
  test('quotes the lower-cased hash', ({ assert }) => {
    assert.equal(etagOf('ABCdef'), '"abcdef"')
  })

  test('matches an identical, weak, listed or wildcard tag', ({ assert }) => {
    const etag = etagOf('abc')

    assert.isTrue(matchesEtag('"abc"', etag))
    assert.isTrue(matchesEtag('W/"abc"', etag))
    assert.isTrue(matchesEtag('"x", "abc"', etag))
    assert.isTrue(matchesEtag('*', etag))
  })

  test('does not match another tag or a missing header', ({ assert }) => {
    const etag = etagOf('abc')

    assert.isFalse(matchesEtag('"other"', etag))
    assert.isFalse(matchesEtag('', etag))
    assert.isFalse(matchesEtag(undefined, etag))
  })
})
