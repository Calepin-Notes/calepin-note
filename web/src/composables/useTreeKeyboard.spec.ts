import { afterEach, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { withSetup } from '@/test/components'
import { useTreeItemFocus, useTreeKeyboard } from './useTreeKeyboard'

let root: HTMLElement | null = null
afterEach(() => root?.remove())

/** A flat tree of rows `a`, `b`, `c` (`b` closed, with children). */
function buildTree(): HTMLElement {
  root = document.createElement('ul')
  root.innerHTML = ['a', 'b', 'c']
    .map(
      (id) =>
        `<li role="treeitem" tabindex="-1" data-tree-id="${id}" data-tree-name="${id}" aria-level="1"${id === 'b' ? ' aria-expanded="false"' : ''}>${id}<button aria-haspopup="menu">menu</button></li>`
    )
    .join('')
  document.body.append(root)
  return root
}

function setup(activeId: string | null = null) {
  const element = buildTree()
  const handlers = { select: vi.fn(), setExpanded: vi.fn(), move: vi.fn() }
  const { result } = withSetup(() =>
    useTreeKeyboard(ref(element), {
      visibleIds: ref(['a', 'b', 'c']),
      activeId: ref(activeId),
      ...handlers,
    })
  )
  const row = (id: string) => element.querySelector<HTMLElement>(`[data-tree-id="${id}"]`) as HTMLElement
  function press(id: string, init: KeyboardEventInit): KeyboardEvent {
    const event = keyOn(row(id), init)
    vi.spyOn(event, 'stopPropagation')
    result.onKeydown(event)
    return event
  }
  return { result, handlers, row, press }
}

/** A keydown event whose target is the row. */
function keyOn(target: HTMLElement, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { ...init, cancelable: true })
  Object.defineProperty(event, 'target', { value: target })
  return event
}

test('holds the tab stop on the first row, then on the selection', () => {
  expect(setup().result.tabbableId.value).toBe('a')
  expect(setup('c').result.tabbableId.value).toBe('c')
})

test('moves the tab stop to the row focused', () => {
  const { result, row } = setup('c')

  result.onFocusin(focusOn(row('b')))

  expect(result.tabbableId.value).toBe('b')
})

function focusOn(target: HTMLElement): FocusEvent {
  const event = new FocusEvent('focusin')
  Object.defineProperty(event, 'target', { value: target })
  return event
}

test('focuses the next row on Down', () => {
  const { row, press } = setup()

  press('a', { key: 'ArrowDown' })

  expect(document.activeElement).toBe(row('b'))
})

test('expands, selects and moves through the handlers', () => {
  const { handlers, press } = setup()

  press('b', { key: 'ArrowRight' })
  press('c', { key: 'Enter' })
  press('c', { key: 'ArrowUp', altKey: true })

  expect(handlers.setExpanded).toHaveBeenCalledWith('b', true)
  expect(handlers.select).toHaveBeenCalledWith('c')
  expect(handlers.move).toHaveBeenCalledWith('c', -1)
})

test('expands every closed row of the level on asterisk', () => {
  const { handlers, press } = setup()

  press('a', { key: '*' })

  expect(handlers.setExpanded.mock.calls).toEqual([['b', true]])
})

test('jumps to the row whose name is typed, and spends the key', () => {
  const { row, press } = setup()

  const event = press('a', { key: 'c' })

  expect(document.activeElement).toBe(row('c'))
  expect(event.defaultPrevented).toBe(true)
  expect(event.stopPropagation).toHaveBeenCalledOnce()
})

test('leaves a letter no row starts with to the app shortcuts', () => {
  const { press } = setup()

  const event = press('a', { key: 'g' })

  expect(event.defaultPrevented).toBe(false)
  expect(event.stopPropagation).not.toHaveBeenCalled()
})

test('opens the row menu on Shift+F10', () => {
  const { row, press } = setup()
  const click = vi.fn()
  row('a').querySelector('button')?.addEventListener('click', click)

  press('a', { key: 'F10', shiftKey: true })

  expect(click).toHaveBeenCalledOnce()
})

test('ignores keys from inside a row', () => {
  const { result, handlers, row } = setup()

  result.onKeydown(keyOn(row('a').querySelector('button') as HTMLElement, { key: 'Enter' }))

  expect(handlers.select).not.toHaveBeenCalled()
})

test('makes every row reachable outside a keyboard tree', () => {
  const { result } = withSetup(() => useTreeItemFocus(() => 'a'))

  expect(result.value).toBe(true)
})
