import { afterEach, expect, test } from 'vitest'
import { ref } from 'vue'
import { useRovingList } from './useRovingList'

let root: HTMLElement | null = null
afterEach(() => root?.remove())

function setup(activeId: string | null = null) {
  root = document.createElement('ul')
  root.innerHTML = ['a', 'b', 'c']
    .map((id) => `<li><button data-roving-id="${id}">${id}</button><button class="menu">menu</button></li>`)
    .join('')
  document.body.append(root)
  const list = root
  const keyboard = useRovingList(ref(list), { ids: ref(['a', 'b', 'c']), activeId: ref(activeId) })
  list.addEventListener('keydown', keyboard.onKeydown)
  list.addEventListener('focusin', keyboard.onFocusin)
  const item = (id: string) => list.querySelector<HTMLElement>(`[data-roving-id="${id}"]`) as HTMLElement
  function press(target: HTMLElement, init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true })
    target.dispatchEvent(event)
    return event
  }
  return { keyboard, item, press, list }
}

test('holds one tab stop: the selection, else the first item', () => {
  expect(setup('c').keyboard.tabbableId.value).toBe('c')
  expect(setup().keyboard.tabbableId.value).toBe('a')
})

test('moves the focus and the tab stop with Down, Up, Home and End', () => {
  const { keyboard, item, press } = setup()
  item('a').focus()

  press(item('a'), { key: 'ArrowDown' })
  expect(document.activeElement).toBe(item('b'))
  expect(keyboard.tabbableId.value).toBe('b')
  press(item('b'), { key: 'End' })
  expect(document.activeElement).toBe(item('c'))
  press(item('c'), { key: 'ArrowUp' })
  press(item('b'), { key: 'Home' })

  expect(document.activeElement).toBe(item('a'))
})

test('stops at the ends', () => {
  const { item, press } = setup()
  item('c').focus()

  const event = press(item('c'), { key: 'ArrowDown' })

  expect(document.activeElement).toBe(item('c'))
  expect(event.defaultPrevented).toBe(false)
})

test('leaves the keys of the other controls of a row, and shortcuts', () => {
  const { item, press, list } = setup()
  item('a').focus()

  press(list.querySelector('.menu') as HTMLElement, { key: 'ArrowDown' })
  press(item('a'), { key: 'ArrowDown', altKey: true })
  press(item('a'), { key: 'ArrowDown', shiftKey: true })

  expect(document.activeElement).toBe(item('a'))
})
