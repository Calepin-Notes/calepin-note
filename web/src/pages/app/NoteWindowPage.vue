<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { brand } from '@calepin/shared/brand'
import { useKeyboardShortcuts } from '@/composables/useKeyboardShortcuts'
import { useNoteWindow } from '@/composables/useNoteWindow'
import { useAuthStore } from '@/stores/auth'
import { useLibraryStore } from '@/stores/library'
import { useTrashStore } from '@/stores/trash'
import AttachmentNotice from '@/components/app/AttachmentNotice.vue'
import CopyNotice from '@/components/app/CopyNotice.vue'
import PluginNotice from '@/components/plugins/PluginNotice.vue'
import LibraryLoadError from '@/components/app/LibraryLoadError.vue'
import SyncIndicator from '@/components/app/SyncIndicator.vue'
import SyncProblemAlert from '@/components/app/SyncProblemAlert.vue'
import NotePanel from '@/components/notes/NotePanel.vue'
import TemplatePicker from '@/components/templates/TemplatePicker.vue'

/**
 * A note in its own window (desktop app, SPEC §8.10): the editor alone,
 * with the sync status, no sidebar nor list. Cmd/Ctrl+Shift+N opens yet
 * another note window from here.
 */
const { t } = useI18n()
const auth = useAuthStore()
const library = useLibraryStore()
const { loadFailed, retrying, retry, reconnect } = useNoteWindow()
useKeyboardShortcuts(['note.newWindow'])
// No list here to take a next note from: the trashed note stays, with its Restore button.
useTrashStore().keepsNoteOpen = true
</script>

<template>
  <div v-if="auth.user" class="flex h-dvh flex-col bg-surface p-safe-edge" data-testid="note-window">
    <header class="flex items-center justify-end gap-3 border-b border-line bg-page px-3 py-1">
      <SyncIndicator />
    </header>
    <main
      v-if="library.ready && !loadFailed && !library.failed"
      :aria-label="t('notes.editor.label')"
      class="flex min-h-0 min-w-0 flex-1 flex-col gap-2 px-3 py-2 md:px-4"
    >
      <NotePanel />
    </main>
    <main v-else class="m-3">
      <h1 class="sr-only">{{ brand.name }}</h1>
      <LibraryLoadError v-if="loadFailed || library.failed" :pending="retrying" @retry="retry" />
      <p v-else class="text-ink-soft">{{ t('common.loading') }}</p>
    </main>
    <TemplatePicker />
    <SyncProblemAlert @reconnect="reconnect" />
    <CopyNotice />
    <PluginNotice />
    <AttachmentNotice />
  </div>
</template>
