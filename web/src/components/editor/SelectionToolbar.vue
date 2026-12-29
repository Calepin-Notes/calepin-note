<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { StateCommand } from '@codemirror/state'
import { Sparkles } from 'lucide-vue-next'
import { openAssistant } from '@/editor/assistant'
import { editorCommands } from '@/editor/editor_commands'
import { formatCommands, formatKeys } from '@/editor/format_actions'
import { useBindingHint } from '@/composables/useBindingHint'
import { useRovingFocus } from '@/composables/useRovingFocus'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import { formatIcons } from './format_icons'

/**
 * Floating toolbar over a text selection (SPEC §8.2), with the AI
 * assistant first when it is switched on (SPEC §8.7).
 */
interface Props {
  top: number
  left: number
  /** Offers the AI assistant for the selection. */
  assistant?: boolean
}

const props = withDefaults(defineProps<Props>(), { assistant: false })
const emit = defineEmits<{ run: [command: StateCommand]; escape: [] }>()
const { t } = useI18n()
const keysOf = useBindingHint(editorCommands)
const toolbar = ref<HTMLElement | null>(null)
const onArrows = useRovingFocus(toolbar, 'button', 'horizontal')

/** Focuses the first button (Alt+F10 from the editor). */
function focusFirst(): void {
  toolbar.value?.querySelector<HTMLElement>('button')?.focus()
}

defineExpose({ focusFirst })
</script>

<template>
  <div
    ref="toolbar"
    role="toolbar"
    :aria-label="t('editor.toolbar.label')"
    class="absolute z-20 flex -translate-y-full flex-wrap rounded-control border border-line bg-surface p-0.5 shadow-float"
    :style="{ top: `${props.top}px`, left: `${props.left}px` }"
    data-testid="selection-toolbar"
    @keydown="onArrows"
    @keydown.escape.prevent="emit('escape')"
    @mousedown.prevent
  >
    <BaseIconButton
      v-if="props.assistant"
      :label="t('assistant.open')"
      :binding="keysOf('assistant.edit')"
      @click="emit('run', openAssistant)"
    >
      <Sparkles class="size-4" aria-hidden="true" />
    </BaseIconButton>
    <BaseIconButton
      v-for="key in formatKeys"
      :key="key"
      :label="t(`editor.toolbar.${key}`)"
      :binding="keysOf(`format.${key}`)"
      @click="emit('run', formatCommands[key])"
    >
      <component :is="formatIcons[key]" class="size-4" aria-hidden="true" />
    </BaseIconButton>
  </div>
</template>
