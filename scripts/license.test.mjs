import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

test('the license file reserves all rights and forbids self-hosting', () => {
  const license = read('LICENSE')

  assert.match(license, /All rights reserved/)
  assert.match(license, /hosting it on a server, for yourself or for others, is not allowed/)
})

for (const folder of ['', 'server/', 'web/', 'shared/', 'desktop/', 'site/']) {
  test(`${folder}package.json grants no open source license`, () => {
    assert.equal(JSON.parse(read(`${folder}package.json`)).license, 'UNLICENSED')
  })
}
