<script setup lang="ts">
import { computed, ref, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Command } from '@codemirror/view'
import { ListIndentDecrease, ListIndentIncrease, Redo2, Sparkles, SquareSlash, Undo2 } from 'lucide-vue-next'
import { openAssistant } from '@/editor/assistant'
import { editBarCommands, editBarKeys, type EditBarKey } from '@/editor/edit_bar'
import { useScrollEdges } from '@/composables/useScrollEdges'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import TableToolbar from './TableToolbar.vue'
import { formatIcons } from './format_icons'

/**
 * Edit bar above a phone's on-screen keyboard (SPEC §8.1): slash commands,
 * the selection toolbar's formatting (inline styles, link, headings, lists,
 * alert), list indentation, undo and redo, plus the table tools while the
 * cursor is in a table. Fixed `bottom` pixels above
 * the bottom of the window (the keyboard's height); scrolls sideways when
 * it overflows, its edges fading where more buttons follow. Pressing a button never takes the focus from the editor, so
 * the keyboard stays open.
 */
interface Props {
  /** Height of the keyboard: the bar sits right above it. */
  bottom: number
  inTable: boolean
  /** Offers the AI assistant for the selection (SPEC §8.7). */
  assistant?: boolean
  /** A passage is selected: without one, the assistant has nothing to work on. */
  hasSelection?: boolean
}

const props = withDefaults(defineProps<Props>(), { assistant: false, hasSelection: false })
const emit = defineEmits<{ run: [command: Command] }>()
const { t } = useI18n()

const icons: Record<EditBarKey, Component> = {
  slash: SquareSlash,
  ...formatIcons,
  outdent: ListIndentDecrease,
  indent: ListIndentIncrease,
  undo: Undo2,
  redo: Redo2,
}

const toolbar = ref<HTMLElement | null>(null)
const { fade } = useScrollEdges(toolbar)

/** No keyboard measured: the bar sits at the bottom, clear of the home indicator. */
const atBottom = computed(() => props.bottom === 0)
</script>

<template>
  <div
    class="fixed inset-x-0 z-30 flex flex-col gap-1 border-t border-outline bg-cream px-1 pt-1"
    :class="atBottom ? 'pb-safe' : 'pb-1'"
    :style="{ bottom: `${props.bottom}px` }"
    data-testid="keyboard-edit-bar"
    @pointerdown.prevent
    @mousedown.prevent
  >
    <TableToolbar v-if="props.inTable" scrolls @run="emit('run', $event)" />
    <div
      ref="toolbar"
      role="toolbar"
      :aria-label="t('editor.editBar.label')"
      class="flex overflow-x-auto"
      :class="fade"
    >
      <BaseIconButton
        v-if="props.assistant"
        :label="t('assistant.open')"
        :disabled="!props.hasSelection"
        @click="emit('run', openAssistant)"
      >
        <Sparkles class="size-5" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton
        v-for="key in editBarKeys"
        :key="key"
        :label="t(`editor.editBar.${key}`)"
        @click="emit('run', editBarCommands[key])"
      >
        <component :is="icons[key]" class="size-5" aria-hidden="true" />
      </BaseIconButton>
    </div>
  </div>
</template>
