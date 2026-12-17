<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeft, ArrowRight, Columns2, Eye, Maximize, Minimize, PencilLine } from 'lucide-vue-next'
import type { Note } from '@calepin/shared'
import { editorModes, type EditorMode } from '@/helpers/editor_preferences'
import { useEditorStore } from '@/stores/editor'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import NoteActions from '@/components/notes/NoteActions.vue'
import PluginHeaderButtons from '@/components/plugins/PluginHeaderButtons.vue'
import EditorOptions from './EditorOptions.vue'
import NoteOutline from './NoteOutline.vue'

/**
 * Header of the editor (SPEC §8.1): back and forward, display modes,
 * outline, display options, distraction-free mode, the buttons of the
 * desktop app's plugins (#211) and the actions menu.
 * Slot `start`: a button placed first (the phone's back button).
 */
interface Props {
  note: Note
  /** Body being edited (the draft), for the outline. */
  body: string
}

const props = defineProps<Props>()
const { t } = useI18n()
const editor = useEditorStore()

const modeIcons: Record<EditorMode, typeof Eye> = { editor: PencilLine, preview: Eye, split: Columns2 }
</script>

<template>
  <div class="flex flex-wrap items-center gap-0.5" data-testid="editor-header">
    <slot name="start" />
    <BaseIconButton :label="t('editor.header.back')" :disabled="!editor.canGoBack" @click="editor.goBack">
      <ArrowLeft class="size-4" aria-hidden="true" />
    </BaseIconButton>
    <BaseIconButton
      :label="t('editor.header.forward')"
      :disabled="!editor.canGoForward"
      @click="editor.goForward"
    >
      <ArrowRight class="size-4" aria-hidden="true" />
    </BaseIconButton>
    <div role="group" :aria-label="t('editor.modes.label')" class="ml-auto flex items-center">
      <BaseIconButton
        v-for="mode in editorModes"
        :key="mode"
        :label="t(`editor.modes.${mode}`)"
        :pressed="editor.mode === mode"
        @click="editor.setMode(mode)"
      >
        <component :is="modeIcons[mode]" class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
    <NoteOutline :note-id="props.note.id" :body="props.body" />
    <EditorOptions />
    <BaseIconButton
      :label="t('editor.header.focusMode')"
      :pressed="editor.focusMode"
      @click="editor.toggleFocusMode"
    >
      <component :is="editor.focusMode ? Minimize : Maximize" class="size-4" aria-hidden="true" />
    </BaseIconButton>
    <PluginHeaderButtons :note="props.note" :body="props.body" />
    <NoteActions :note="props.note" />
  </div>
</template>
