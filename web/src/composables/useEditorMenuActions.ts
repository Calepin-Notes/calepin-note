import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { MenuItem } from '@/components/base/BaseMenu.vue'
import { useEditorStore } from '@/stores/editor'
import { useScreen } from './useScreen'

/**
 * Actions of the editor in the note's actions menu: the display options, a
 * rare choice (issue #313), and, on a phone, the buttons its header has no
 * room for (issue #55).
 */
export function useEditorMenuActions(): {
  items: ComputedRef<MenuItem[]>
  /** Runs an item of this menu; `false` when the key is not one of them. */
  run: (key: string) => boolean
  /** Whether the dialog of the display options is open. */
  optionsOpen: Ref<boolean>
} {
  const { t } = useI18n()
  const { isPhone } = useScreen()
  const editor = useEditorStore()
  const optionsOpen = ref(false)

  const actions: Record<string, () => void> = {
    previousNote: editor.goBack,
    nextNote: editor.goForward,
    split: editor.toggleSplit,
    focusMode: editor.toggleFocusMode,
    options: () => (optionsOpen.value = true),
  }

  const items = computed<MenuItem[]>(() => [
    ...(isPhone.value
      ? [
          { key: 'previousNote', label: t('editor.header.back'), disabled: !editor.canGoBack },
          { key: 'nextNote', label: t('editor.header.forward'), disabled: !editor.canGoForward },
          {
            key: 'split',
            label: t(editor.mode === 'split' ? 'editor.phone.leaveSplit' : 'editor.phone.split'),
          },
          {
            key: 'focusMode',
            label: t(editor.focusMode ? 'editor.phone.leaveFocusMode' : 'editor.phone.focusMode'),
          },
        ]
      : []),
    { key: 'options', label: t('editor.options.label') },
  ])

  function run(key: string): boolean {
    const action = actions[key]
    action?.()
    return action !== undefined
  }

  return { items, run, optionsOpen }
}
