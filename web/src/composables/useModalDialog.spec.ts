import { afterEach, expect, test, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { useModalDialog } from './useModalDialog'

afterEach(() => document.body.replaceChildren())

/** A trigger button and a dialog with one field, open while `open` is true. */
function setup() {
  const open = ref(false)
  const locked = ref(false)
  const onClosed = vi.fn(() => (open.value = false))
  const onShown = vi.fn()
  const Host = defineComponent({
    setup() {
      const dialog = ref<HTMLDialogElement | null>(null)
      useModalDialog(dialog, { isOpen: () => open.value, onClosed, onShown, isLocked: () => locked.value })
      return () => [h('button', { id: 'trigger' }, 'Open'), h('dialog', { ref: dialog }, [h('input')])]
    },
  })
  const wrapper = mount(Host, { attachTo: document.body })
  const trigger = document.getElementById('trigger') as HTMLButtonElement
  const dialog = wrapper.get('dialog').element as HTMLDialogElement
  return { open, locked, onClosed, onShown, trigger, dialog }
}

test('shows the dialog as a modal when opened', async () => {
  const { open, onShown, dialog } = setup()

  open.value = true
  await flushPromises()

  expect(dialog.open).toBe(true)
  expect(onShown).toHaveBeenCalledOnce()
})

test('gives the focus back to the trigger once closed', async () => {
  const { open, trigger, dialog } = setup()
  trigger.focus()
  open.value = true
  await flushPromises()
  dialog.querySelector('input')?.focus()
  // Closing takes the focus away from the dialog's field.
  ;(document.activeElement as HTMLElement).blur()

  open.value = false
  await nextTick()

  expect(dialog.open).toBe(false)
  expect(document.activeElement).toBe(trigger)
})

test('follows a close by the browser (Escape) and restores the focus', async () => {
  const { open, onClosed, trigger, dialog } = setup()
  trigger.focus()
  open.value = true
  await flushPromises()
  trigger.blur()

  dialog.close()

  expect(onClosed).toHaveBeenCalledOnce()
  expect(open.value).toBe(false)
  expect(document.activeElement).toBe(trigger)
})

// Regression (issue #142): after the tour of a wizard opened by itself, the focus was on `body`.
test('without a trigger to go back to, the focus goes to the main content', async () => {
  const main = document.createElement('main')
  document.body.append(main)
  const { open, dialog } = setup()
  open.value = true
  await flushPromises()
  dialog.querySelector('input')?.focus()
  ;(document.activeElement as HTMLElement).blur()

  open.value = false
  await nextTick()

  expect(document.activeElement).toBe(main)
})

test('leaves the focus where the closing action put it', async () => {
  const { open, trigger, dialog } = setup()
  const elsewhere = document.createElement('button')
  document.body.append(elsewhere)
  trigger.focus()
  open.value = true
  await flushPromises()

  elsewhere.focus()
  open.value = false
  await nextTick()

  expect(dialog.open).toBe(false)
  expect(document.activeElement).toBe(elsewhere)
})

test('refuses Escape while locked, and takes it again once unlocked', async () => {
  const { open, locked, dialog } = setup()
  open.value = true
  locked.value = true
  await flushPromises()

  const refused = new Event('cancel', { cancelable: true })
  dialog.dispatchEvent(refused)
  expect(refused.defaultPrevented).toBe(true)

  locked.value = false
  const taken = new Event('cancel', { cancelable: true })
  dialog.dispatchEvent(taken)
  expect(taken.defaultPrevented).toBe(false)
})

test('shows a locked dialog again when the browser closed it anyway', async () => {
  const { open, locked, onClosed, dialog } = setup()
  open.value = true
  locked.value = true
  await flushPromises()

  dialog.close()

  expect(dialog.open).toBe(true)
  expect(onClosed).not.toHaveBeenCalled()
  expect(open.value).toBe(true)
})

test('closes a locked dialog when its open state says so', async () => {
  const { open, locked, dialog } = setup()
  open.value = true
  locked.value = true
  await flushPromises()

  open.value = false
  await nextTick()

  expect(dialog.open).toBe(false)
})
