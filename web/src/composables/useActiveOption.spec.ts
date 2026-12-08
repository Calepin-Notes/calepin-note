import { expect, test } from 'vitest'
import { nextTick, ref } from 'vue'
import { useActiveOption } from './useActiveOption'

const key = (name: string) => new KeyboardEvent('keydown', { key: name, cancelable: true })

test('moves with the arrows and wraps around', () => {
  const { active, onArrow } = useActiveOption(ref(['a', 'b', 'c']))
  onArrow(key('ArrowUp'))
  expect(active.value).toBe(2)
  onArrow(key('ArrowDown'))
  expect(active.value).toBe(0)
})

test('ignores other keys and leaves them to the field', () => {
  const { active, onArrow } = useActiveOption(ref(['a']))
  const event = key('Enter')
  expect(onArrow(event)).toBe(false)
  expect(event.defaultPrevented).toBe(false)
  expect(active.value).toBe(0)
})

test('goes back to the first option when the list changes', async () => {
  const options = ref(['a', 'b'])
  const { active, onArrow } = useActiveOption(options)
  onArrow(key('ArrowDown'))
  options.value = ['c']
  await nextTick()
  expect(active.value).toBe(0)
})

test('stays put on an empty list', () => {
  const { active, onArrow } = useActiveOption(ref([]))
  expect(onArrow(key('ArrowDown'))).toBe(true)
  expect(active.value).toBe(0)
})
