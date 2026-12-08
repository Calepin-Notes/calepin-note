<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { StateCommand } from '@codemirror/state'
import {
  Bold,
  Code,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Link,
  List,
  ListOrdered,
  ListTodo,
  MessageSquareWarning,
} from 'lucide-vue-next'
import {
  insertAlert,
  insertLink,
  setLineKind,
  toggleBold,
  toggleCode,
  toggleHighlight,
  toggleItalic,
} from '@/editor/formatting'
import { useRovingFocus } from '@/composables/useRovingFocus'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Floating toolbar over a text selection (SPEC §8.2).
 */
interface Props {
  top: number
  left: number
}

const props = defineProps<Props>()
const emit = defineEmits<{ run: [command: StateCommand]; escape: [] }>()
const { t } = useI18n()
const toolbar = ref<HTMLElement | null>(null)
const onArrows = useRovingFocus(toolbar, 'button', 'horizontal')

/** Focuses the first button (Alt+F10 from the editor). */
function focusFirst(): void {
  toolbar.value?.querySelector<HTMLElement>('button')?.focus()
}

defineExpose({ focusFirst })

const buttons = [
  { key: 'bold', icon: Bold, command: toggleBold },
  { key: 'italic', icon: Italic, command: toggleItalic },
  { key: 'code', icon: Code, command: toggleCode },
  { key: 'link', icon: Link, command: insertLink },
  { key: 'highlight', icon: Highlighter, command: toggleHighlight },
  { key: 'h1', icon: Heading1, command: setLineKind('h1') },
  { key: 'h2', icon: Heading2, command: setLineKind('h2') },
  { key: 'h3', icon: Heading3, command: setLineKind('h3') },
  { key: 'bullet', icon: List, command: setLineKind('bullet') },
  { key: 'ordered', icon: ListOrdered, command: setLineKind('ordered') },
  { key: 'task', icon: ListTodo, command: setLineKind('task') },
  { key: 'alert', icon: MessageSquareWarning, command: insertAlert('note') },
]
</script>

<template>
  <div
    ref="toolbar"
    role="toolbar"
    :aria-label="t('editor.toolbar.label')"
    class="absolute z-20 flex -translate-y-full flex-wrap rounded-control border-2 border-outline bg-white p-0.5 shadow-sm"
    :style="{ top: `${props.top}px`, left: `${props.left}px` }"
    data-testid="selection-toolbar"
    @keydown="onArrows"
    @keydown.escape.prevent="emit('escape')"
    @mousedown.prevent
  >
    <BaseIconButton
      v-for="button in buttons"
      :key="button.key"
      :label="t(`editor.toolbar.${button.key}`)"
      @click="emit('run', button.command)"
    >
      <component :is="button.icon" class="size-4" aria-hidden="true" />
    </BaseIconButton>
  </div>
</template>
