import { expect, test } from 'vitest'
import { ref } from 'vue'
import { useRovingFocus } from './useRovingFocus'

test('moves the focus between the matching controls', () => {
  const container = document.createElement('div')
  container.innerHTML = '<button>a</button><button>b</button><span tabindex="0">c</span>'
  document.body.append(container)
  const onKeydown = useRovingFocus(ref(container), 'button', 'horizontal')
  const [first, second] = container.querySelectorAll('button')
  first?.focus()

  const event = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })
  onKeydown(event)

  expect(document.activeElement).toBe(second)
  expect(event.defaultPrevented).toBe(true)
  container.remove()
})

test('leaves other keys alone', () => {
  const container = document.createElement('div')
  container.innerHTML = '<button>a</button>'
  const event = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true })
  useRovingFocus(ref(container), 'button', 'vertical')(event)
  expect(event.defaultPrevented).toBe(false)
})

test('stops at the ends of a list', () => {
  const container = document.createElement('div')
  container.innerHTML = '<button>a</button><button>b</button>'
  document.body.append(container)
  const last = container.querySelectorAll('button')[1]
  last?.focus()

  useRovingFocus(
    ref(container),
    'button',
    'vertical',
    'stop'
  )(new KeyboardEvent('keydown', { key: 'ArrowDown' }))

  expect(document.activeElement).toBe(last)
  container.remove()
})
