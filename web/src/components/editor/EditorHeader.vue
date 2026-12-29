<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ArrowLeft, ArrowRight, Columns2, Eye, Maximize, Minimize, PencilLine } from 'lucide-vue-next'
import type { Note } from '@calepin/shared'
import { editorModes, type EditorMode } from '@/helpers/editor_preferences'
import { useBindingHint } from '@/composables/useBindingHint'
import { useCommands } from '@/composables/useCommands'
import { useScreen } from '@/composables/useScreen'
import { useEditorStore } from '@/stores/editor'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import NoteActions from '@/components/notes/NoteActions.vue'
import PluginHeaderButtons from '@/components/plugins/PluginHeaderButtons.vue'
import NoteOutline from './NoteOutline.vue'

/**
 * Header of the editor (SPEC §8.1): back and forward, display modes,
 * outline, distraction-free mode, the buttons of the desktop app's plugins
 * (#211) and the actions menu, which holds the display options (issue #313).
 * A phone keeps one row (issue #55): the preview, the outline and the
 * actions menu with the rest (`useEditorMenuActions`).
 * Slot `start`: what comes first in the row (the button of the note list).
 */
interface Props {
  note: Note
  /** Body being edited (the draft), for the outline. */
  body: string
}

const props = defineProps<Props>()
const { t } = useI18n()
const editor = useEditorStore()
const { isPhone } = useScreen()
const keysOf = useBindingHint(useCommands().all)

const modeIcons: Record<EditorMode, typeof Eye> = { editor: PencilLine, preview: Eye, split: Columns2 }
/** Command that switches to each mode; none for the editor alone. */
const modeCommands: Record<EditorMode, string> = {
  editor: '',
  preview: 'editor.togglePreview',
  split: 'editor.toggleSplit',
}
</script>

<template>
  <div class="flex flex-wrap items-center gap-0.5" data-testid="editor-header">
    <slot name="start" />
    <template v-if="!isPhone">
      <BaseIconButton
        :label="t('editor.header.back')"
        :binding="keysOf('history.back')"
        :disabled="!editor.canGoBack"
        @click="editor.goBack"
      >
        <ArrowLeft class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton
        :label="t('editor.header.forward')"
        :binding="keysOf('history.forward')"
        :disabled="!editor.canGoForward"
        @click="editor.goForward"
      >
        <ArrowRight class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <div
        role="group"
        :aria-label="t('editor.modes.label')"
        class="ml-auto mr-1 flex items-center rounded-control ring-1 ring-line"
      >
        <BaseIconButton
          v-for="mode in editorModes"
          :key="mode"
          :label="t(`editor.modes.${mode}`)"
          :binding="keysOf(modeCommands[mode])"
          :pressed="editor.mode === mode"
          @click="editor.setMode(mode)"
        >
          <component :is="modeIcons[mode]" class="size-4" aria-hidden="true" />
        </BaseIconButton>
      </div>
    </template>
    <BaseIconButton
      v-else
      class="ml-auto"
      :label="t('editor.phone.preview')"
      :pressed="editor.mode === 'preview'"
      @click="editor.togglePreview"
    >
      <Eye class="size-4" aria-hidden="true" />
    </BaseIconButton>
    <NoteOutline :note-id="props.note.id" :body="props.body" :binding="keysOf('editor.outline')" />
    <template v-if="!isPhone">
      <BaseIconButton
        :label="t('editor.header.focusMode')"
        :binding="keysOf('editor.toggleFocus')"
        :pressed="editor.focusMode"
        @click="editor.toggleFocusMode"
      >
        <component :is="editor.focusMode ? Minimize : Maximize" class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </template>
    <PluginHeaderButtons :note="props.note" :body="props.body" />
    <NoteActions :note="props.note" :binding="keysOf('editor.actions')" />
  </div>
</template>
