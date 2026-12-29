<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Note } from '@calepin/shared'
import { useDesktopNoteActions } from '@/composables/useDesktopNoteActions'
import { useExport } from '@/composables/useExport'
import { useNoteActions } from '@/composables/useNoteActions'
import { useEditorMenuActions } from '@/composables/useEditorMenuActions'
import { useNoteTemplates } from '@/composables/useNoteTemplates'
import { useEditorStore } from '@/stores/editor'
import { useExportsStore } from '@/stores/exports'
import { useNotesStore } from '@/stores/notes'
import { useSharesStore } from '@/stores/shares'
import { useTrashStore } from '@/stores/trash'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseMenu, { type MenuItem } from '@/components/base/BaseMenu.vue'
import { useCopy } from '@/composables/useCopy'
import { canShareNote } from '@/helpers/shared_notes'
import { focusMainIfLost } from '@/helpers/skip_link'
import { pluginNote } from '@/helpers/plugin_contributions'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import { useLibraryStore } from '@/stores/library'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import EditorOptionsFields from '@/components/editor/EditorOptionsFields.vue'
import RevisionHistory from '@/components/history/RevisionHistory.vue'
import NoteShareDialog from '@/components/share/NoteShareDialog.vue'

/**
 * Actions menu of the open note (« ⋯ » or Ctrl/Cmd+J, SPEC §8.1), with the
 * revision history (SPEC §8.4), the note's export and its public link
 * (SPEC §8.8). The share dialog is also opened from the command palette. The
 * menu also holds the display options and, on a phone, the header's other
 * buttons (`useEditorMenuActions`); in the desktop app, the presentation and
 * the note's own window (issue #339).
 */
interface Props {
  note: Note
  /** Keys that open the menu, shown in its tooltip. */
  binding?: string | undefined
}

const props = withDefaults(defineProps<Props>(), { binding: undefined })
const { t } = useI18n()
const notes = useNotesStore()
const editor = useEditorStore()
const exports = useExportsStore()
const shares = useSharesStore()
const plugins = usePluginRegistryStore()
const library = useLibraryStore()
const trash = useTrashStore()
const { duplicateNote, restoreNotes } = useNoteActions()
const { exportNote } = useExport()
const { saveNoteAsTemplate } = useNoteTemplates()
const { copyId } = useCopy()
const editorActions = useEditorMenuActions()
const desktop = useDesktopNoteActions()
/** `v-model` in the template needs the ref itself. */
const optionsOpen = editorActions.optionsOpen
const confirmDelete = ref(false)
const noteTitle = computed(() => props.note.title.trim() || t('notes.list.untitled'))
const historyOpen = ref(false)
const menu = ref<InstanceType<typeof BaseMenu> | null>(null)
/** A note in the trash cannot be shared: its dialog never opens. */
const shareOpen = computed({
  get: () => shares.dialogNoteId === props.note.id && canShareNote(props.note),
  set: (isOpen) => (isOpen ? shares.openDialog(props.note.id) : shares.closeDialog()),
})

/** Actions the desktop app's plugins add (#211), keyed `plugin:<plugin>.<id>`. */
const pluginItems = computed<MenuItem[]>(() =>
  plugins.noteActions.map((action) => ({ key: `plugin:${action.key}`, label: action.value.label }))
)

const desktopItems = computed<MenuItem[]>(() =>
  desktop.areOffered()
    ? [
        { key: 'present', label: t('notes.editor.present') },
        { key: 'openWindow', label: t('notes.editor.openWindow') },
      ]
    : []
)

const items = computed<MenuItem[]>(() =>
  props.note.trashed_at
    ? [
        { key: 'restore', label: t('notes.editor.restore') },
        ...editorActions.items.value,
        { key: 'deleteForever', label: t('notes.editor.deleteForever'), danger: true },
      ]
    : [
        { key: 'pin', label: props.note.pinned ? t('notes.editor.unpin') : t('notes.editor.pin') },
        { key: 'duplicate', label: t('notes.editor.duplicate') },
        ...desktopItems.value,
        { key: 'history', label: t('notes.editor.history') },
        { key: 'share', label: t('share.action') },
        { key: 'saveAsTemplate', label: t('templates.saveAsTemplate') },
        // One export at a time: the items wait while another one runs.
        { key: 'exportMarkdown', label: t('export.note.markdown'), disabled: exports.busy },
        { key: 'exportHtml', label: t('export.note.html'), disabled: exports.busy },
        { key: 'copyId', label: t('common.copyId') },
        ...pluginItems.value,
        ...editorActions.items.value,
        { key: 'trash', label: t('notes.editor.trash'), danger: true },
      ]
)

async function moveToTrash(): Promise<void> {
  await trash.trash([props.note.id])
  await nextTick()
  focusMainIfLost()
}

const actions: Record<string, () => unknown> = {
  restore: () => restoreNotes([props.note.id]),
  deleteForever: () => (confirmDelete.value = true),
  pin: () => notes.update(props.note.id, { pinned: !props.note.pinned }),
  duplicate: () => duplicateNote(props.note.id),
  present: () => desktop.presentNote(props.note.id),
  openWindow: () => desktop.openInWindow(props.note.id),
  history: () => (historyOpen.value = true),
  share: () => shares.openDialog(props.note.id),
  saveAsTemplate: () => saveNoteAsTemplate(props.note.id),
  exportMarkdown: () => exportNote(props.note.id, 'markdown'),
  exportHtml: () => exportNote(props.note.id, 'html'),
  trash: moveToTrash,
  copyId: () => copyId(props.note.id),
}

/**
 * A plugin's action gets a copy of the note with the text being edited:
 * the draft is saved first, then the note read again.
 */
async function runPluginAction(key: string): Promise<void> {
  const action = plugins.noteActions.find((candidate) => `plugin:${candidate.key}` === key)
  if (!action) return
  await library.flushPending()
  const [saved] = await library.readNotes([props.note.id])
  void plugins.call(action.owner, () => action.value.run(pluginNote(saved ?? props.note)))
}

function select(key: string): void {
  if (key.startsWith('plugin:')) return void runPluginAction(key)
  if (editorActions.run(key)) return
  void actions[key]?.()
}

watch(
  () => editor.actionsRequest,
  () => void menu.value?.show()
)
</script>

<template>
  <BaseMenu
    ref="menu"
    :label="t('editor.header.actions')"
    :binding="props.binding"
    :items="items"
    @select="select"
  />
  <ConfirmDialog
    v-model:open="confirmDelete"
    danger
    :title="t('notes.confirm.deleteForeverTitle')"
    :body="t('notes.confirm.deleteForeverBody', { title: noteTitle }, 1)"
    :confirm-label="t('notes.confirm.deleteForever')"
    :cancel-label="t('notes.confirm.cancel')"
    @confirm="notes.deleteForever([props.note.id])"
  />
  <BaseDialog v-model:open="historyOpen" :title="t('sync.history.title')" size="wide">
    <RevisionHistory :note="props.note" />
    <template #actions>
      <BaseButton variant="secondary" @click="historyOpen = false">{{ t('sync.history.close') }}</BaseButton>
    </template>
  </BaseDialog>
  <BaseDialog v-model:open="optionsOpen" :title="t('editor.options.label')">
    <EditorOptionsFields />
    <template #actions>
      <BaseButton variant="secondary" @click="optionsOpen = false">{{ t('editor.phone.close') }}</BaseButton>
    </template>
  </BaseDialog>
  <NoteShareDialog v-model:open="shareOpen" :note-id="props.note.id" />
</template>
