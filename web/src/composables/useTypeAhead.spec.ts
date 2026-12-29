import { expect, test } from 'vitest'
import { typeAheadDelay } from '@/helpers/type_ahead'
import { useTypeAhead } from './useTypeAhead'

const names = ['Work', 'Home', 'Hobbies']

test('adds up the characters typed in a row', () => {
  const typeAhead = useTypeAhead(() => 1000)

  expect(typeAhead({ key: 'h' }, names, 0)).toBe(1)
  expect(typeAhead({ key: 'o' }, names, 1)).toBe(1)
  expect(typeAhead({ key: 'b' }, names, 1)).toBe(2)
})

test('starts again after a pause', () => {
  let time = 1000
  const typeAhead = useTypeAhead(() => time)
  typeAhead({ key: 'h' }, names, 0)

  time += typeAheadDelay + 1

  expect(typeAhead({ key: 'w' }, names, 1)).toBe(0)
})

test('leaves other keys alone', () => {
  expect(useTypeAhead(() => 1000)({ key: 'Tab' }, names, 0)).toBeNull()
})
