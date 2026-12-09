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

test('keeps the highlighted option when the list recomputes around it', async () => {
  const options = ref(['a', 'b', 'c'])
  const { active, onArrow } = useActiveOption(options, { keyOf: (option) => option })
  onArrow(key('ArrowDown'))
  onArrow(key('ArrowDown'))

  options.value = ['new', 'a', 'b', 'c']
  await nextTick()

  expect(active.value).toBe(3)
})

test('goes back to the first option when the highlighted one is gone', async () => {
  const options = ref(['a', 'b'])
  const { active, onArrow } = useActiveOption(options, { keyOf: (option) => option })
  onArrow(key('ArrowDown'))
  options.value = ['a', 'c']
  await nextTick()
  expect(active.value).toBe(0)
})

test('goes back to the first option when the query changes', async () => {
  const options = ref(['a', 'b'])
  const query = ref('')
  const { active, onArrow } = useActiveOption(options, { keyOf: (option) => option, resetOn: query })
  onArrow(key('ArrowDown'))

  query.value = 'x'
  options.value = ['a', 'b']
  await nextTick()

  expect(active.value).toBe(0)
})
