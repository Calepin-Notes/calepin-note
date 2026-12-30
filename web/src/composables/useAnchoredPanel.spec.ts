import { afterEach, expect, test, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { withSetup } from '@/test/components'
import { useAnchoredPanel } from './useAnchoredPanel'

afterEach(() => vi.restoreAllMocks())

function setup() {
  const anchor = document.createElement('button')
  const rect = vi.spyOn(anchor, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 100, 200, 30))
  const panel = document.createElement('div')
  const showPopover = vi.fn()
  panel.showPopover = showPopover
  const open = ref(false)
  const { result, wrapper } = withSetup(() => useAnchoredPanel(ref(anchor), ref(panel), open))
  return { rect, showPopover, open, result, wrapper }
}

test('shows the panel above everything, under its field', async () => {
  const { result, showPopover } = setup()
  await result.show()
  expect(showPopover).toHaveBeenCalledOnce()
  expect(result.position.value).toEqual({ top: 134, left: 20, width: 200 })
})

test('follows the field while open only', async () => {
  const { result, rect, open, wrapper } = setup()
  open.value = true
  await nextTick()
  rect.mockReturnValue(new DOMRect(20, 60, 200, 30))
  window.dispatchEvent(new Event('scroll'))
  expect(result.position.value.top).toBe(94)

  wrapper.unmount()
  rect.mockReturnValue(new DOMRect(20, 10, 200, 30))
  window.dispatchEvent(new Event('scroll'))
  expect(result.position.value.top).toBe(94)
})
