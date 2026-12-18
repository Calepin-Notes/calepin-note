import assert from 'node:assert/strict'
import { test } from 'node:test'

import { cookieHeader, cookiesFrom, firstAssetPath, xsrfHeader } from './smoke_http.mjs'

test('cookiesFrom keeps name and value of each cookie, the latest winning', () => {
  const jar = cookiesFrom(['a=1; Path=/; HttpOnly', 'b=x=y; Secure'], new Map([['a', '0'], ['c', '3']]))

  assert.deepEqual([...jar], [['a', '1'], ['c', '3'], ['b', 'x=y']])
  assert.deepEqual([...cookiesFrom(undefined)], [])
})

test('cookieHeader writes the jar as a cookie header', () => {
  assert.equal(cookieHeader(new Map([['a', '1'], ['b', '2']])), 'a=1; b=2')
})

test('xsrfHeader decodes the XSRF-TOKEN cookie', () => {
  assert.equal(xsrfHeader(new Map([['XSRF-TOKEN', 'ab%3D%3D']])), 'ab==')
  assert.equal(xsrfHeader(new Map()), undefined)
})

test('firstAssetPath finds the hashed entry script of the document', () => {
  const html = '<script type="module" crossorigin src="/assets/index-DenUOL4q.js"></script>'

  assert.equal(firstAssetPath(html), '/assets/index-DenUOL4q.js')
  assert.equal(firstAssetPath('<div id="app"></div>'), null)
})
