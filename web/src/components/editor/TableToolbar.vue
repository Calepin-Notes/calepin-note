<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { StateCommand } from '@codemirror/state'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BetweenHorizontalStart,
  BetweenVerticalStart,
  Columns2,
  Rows2,
  Sparkles,
} from 'lucide-vue-next'
import { tableCommands } from '@/editor/tables'
import { useRovingFocus } from '@/composables/useRovingFocus'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Table toolbar, shown while the cursor is in a table (SPEC §8.2): align
 * the column, add, delete and move rows and columns, tidy the table.
 */
interface Props {
  /** One row that scrolls sideways (the phone's edit bar) rather than wrapping. */
  scrolls?: boolean
}

const props = withDefaults(defineProps<Props>(), { scrolls: false })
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
  { key: 'alignNone', icon: AlignJustify, command: tableCommands.align('none') },
  { key: 'alignLeft', icon: AlignLeft, command: tableCommands.align('left') },
  { key: 'alignCenter', icon: AlignCenter, command: tableCommands.align('center') },
  { key: 'alignRight', icon: AlignRight, command: tableCommands.align('right') },
  { key: 'insertRowAfter', icon: BetweenHorizontalStart, command: tableCommands.insertRowAfter },
  { key: 'deleteRow', icon: Rows2, command: tableCommands.deleteRow },
  { key: 'moveRowUp', icon: ArrowUp, command: tableCommands.moveRowUp },
  { key: 'moveRowDown', icon: ArrowDown, command: tableCommands.moveRowDown },
  { key: 'insertColumnAfter', icon: BetweenVerticalStart, command: tableCommands.insertColumnAfter },
  { key: 'deleteColumn', icon: Columns2, command: tableCommands.deleteColumn },
  { key: 'moveColumnLeft', icon: ArrowLeft, command: tableCommands.moveColumnLeft },
  { key: 'moveColumnRight', icon: ArrowRight, command: tableCommands.moveColumnRight },
  { key: 'format', icon: Sparkles, command: tableCommands.format },
]
</script>

<template>
  <div
    ref="toolbar"
    role="toolbar"
    :aria-label="t('editor.table.label')"
    class="flex items-center rounded-control border border-line bg-surface-muted p-0.5"
    :class="props.scrolls ? 'overflow-x-auto' : 'flex-wrap'"
    data-testid="table-toolbar"
    @keydown="onArrows"
    @keydown.escape.prevent="emit('escape')"
    @mousedown.prevent
  >
    <BaseIconButton
      v-for="button in buttons"
      :key="button.key"
      :label="t(`editor.table.${button.key}`)"
      @click="emit('run', button.command)"
    >
      <component :is="button.icon" class="size-4" aria-hidden="true" />
    </BaseIconButton>
  </div>
</template>
