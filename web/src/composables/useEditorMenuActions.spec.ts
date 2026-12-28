import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { defineComponent } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { useEditorStore } from '@/stores/editor'
import { testI18n } from '@/test/i18n'
import { stubScreen } from '@/test/media'
import { useEditorMenuActions } from './useEditorMenuActions'

beforeEach(() => {
  localStorage.clear()
  setActivePinia(createPinia())
})
afterEach(() => vi.unstubAllGlobals())

function actionsOn(width: number): ReturnType<typeof useEditorMenuActions> {
  stubScreen(width)
  let actions: ReturnType<typeof useEditorMenuActions> | null = null
  mount(
    defineComponent({
      setup() {
        actions = useEditorMenuActions()
        return () => null
      },
    }),
    { global: { plugins: [testI18n()] } }
  )
  if (!actions) throw new Error('not mounted')
  return actions
}

const label = (actions: ReturnType<typeof useEditorMenuActions>, key: string) =>
  actions.items.value.find((item) => item.key === key)?.label

test('only adds the display options to the menu of a wider screen', () => {
  expect(actionsOn(1280).items.value).toEqual([{ key: 'options', label: 'Display options' }])
})

test('disables the previous and next notes without any', () => {
  expect(actionsOn(390).items.value.slice(0, 2)).toMatchObject([
    { key: 'previousNote', disabled: true },
    { key: 'nextNote', disabled: true },
  ])
})

test('enters then leaves side by side and distraction-free mode', () => {
  const actions = actionsOn(390)

  expect(actions.run('split')).toBe(true)
  expect(actions.run('focusMode')).toBe(true)

  expect(useEditorStore().mode).toBe('split')
  expect(useEditorStore().focusMode).toBe(true)
  expect(label(actions, 'split')).toBe('Leave side by side')
  expect(label(actions, 'focusMode')).toBe('Leave distraction-free mode')
})

test('opens the display options and leaves the other keys alone', () => {
  const actions = actionsOn(390)

  expect(actions.run('trash')).toBe(false)
  expect(actions.optionsOpen.value).toBe(false)
  actions.run('options')

  expect(actions.optionsOpen.value).toBe(true)
})
