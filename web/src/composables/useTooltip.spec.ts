import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { effectScope, nextTick, ref, type EffectScope } from 'vue'
import { TOOLTIP_DELAY, useTooltip } from './useTooltip'

let scope: EffectScope

beforeEach(() => {
  vi.useFakeTimers()
  scope = effectScope()
})
afterEach(() => {
  scope.stop()
  document.body.innerHTML = ''
  vi.useRealTimers()
})

async function control(enabled = () => true) {
  const button = document.body.appendChild(document.createElement('button'))
  const anchor = ref<HTMLElement | null>(button)
  const tooltip = scope.run(() => useTooltip(anchor, enabled))
  if (!tooltip) throw new Error('No scope')
  await nextTick()
  return { button, ...tooltip }
}

const point = (button: HTMLElement, name: string, pointerType = 'mouse') =>
  button.dispatchEvent(new PointerEvent(name, { pointerType }))

test('shows after a pause of the pointer and goes when it leaves', async () => {
  const { button, shown } = await control()

  point(button, 'pointerenter')
  vi.advanceTimersByTime(TOOLTIP_DELAY - 1)
  expect(shown.value).toBe(false)
  vi.advanceTimersByTime(1)
  expect(shown.value).toBe(true)

  point(button, 'pointerleave')
  expect(shown.value).toBe(false)
})

test('never shows for a pointer that only crosses the control', async () => {
  const { button, shown } = await control()

  point(button, 'pointerenter')
  point(button, 'pointerleave')
  vi.runAllTimers()

  expect(shown.value).toBe(false)
})

test('never shows for a finger', async () => {
  const { button, shown } = await control()

  point(button, 'pointerenter', 'touch')
  vi.runAllTimers()

  expect(shown.value).toBe(false)
})

test('shows at once on keyboard focus, not on the focus of a click', async () => {
  const { button, shown } = await control()
  const focusVisible = vi.spyOn(button, 'matches').mockReturnValue(false)

  button.dispatchEvent(new FocusEvent('focus'))
  expect(shown.value).toBe(false)

  focusVisible.mockReturnValue(true)
  button.dispatchEvent(new FocusEvent('focus'))
  expect(shown.value).toBe(true)

  button.dispatchEvent(new FocusEvent('blur'))
  expect(shown.value).toBe(false)
})

test.each(['pointerdown', 'click'])('goes when the control is used (%s)', async (name) => {
  const { button, shown } = await control()
  point(button, 'pointerenter')
  vi.runAllTimers()

  point(button, name)

  expect(shown.value).toBe(false)
})

test('Escape hides it and still reaches the page', async () => {
  const { button, shown } = await control()
  const onPage = vi.fn()
  document.body.addEventListener('keydown', onPage, { once: true })
  point(button, 'pointerenter')
  vi.runAllTimers()

  button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

  expect(shown.value).toBe(false)
  expect(onPage).toHaveBeenCalledOnce()
})

test('shows one tooltip at a time', async () => {
  const first = await control()
  const second = await control()

  point(first.button, 'pointerenter')
  vi.runAllTimers()
  point(second.button, 'pointerenter')
  vi.runAllTimers()

  expect(first.shown.value).toBe(false)
  expect(second.shown.value).toBe(true)
})

test('goes when it is disabled, and does not come while it is', async () => {
  const enabled = ref(true)
  const { button, shown } = await control(() => enabled.value)
  point(button, 'pointerenter')
  vi.runAllTimers()

  enabled.value = false
  await nextTick()
  expect(shown.value).toBe(false)

  point(button, 'pointerenter')
  vi.runAllTimers()
  expect(shown.value).toBe(false)
})
