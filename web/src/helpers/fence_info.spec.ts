import { expect, test } from 'vitest'
import { parseFenceInfo } from './fence_info'

test('reads the language alone', () => {
  expect(parseFenceInfo(' TS ')).toEqual({ lang: 'ts', title: null })
  expect(parseFenceInfo('')).toEqual({ lang: '', title: null })
})

test('reads a file name after a colon', () => {
  expect(parseFenceInfo('ts:src/app.ts')).toEqual({ lang: 'ts', title: 'src/app.ts' })
  expect(parseFenceInfo('ts:')).toEqual({ lang: 'ts', title: null })
})

test('reads a title attribute, quoted or not', () => {
  expect(parseFenceInfo('js title=app.js')).toEqual({ lang: 'js', title: 'app.js' })
  expect(parseFenceInfo('js title="my app.js"')).toEqual({ lang: 'js', title: 'my app.js' })
  expect(parseFenceInfo("js title='a b'")).toEqual({ lang: 'js', title: 'a b' })
})
