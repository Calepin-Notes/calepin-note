<script setup lang="ts">
import { computed, onMounted, toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Note } from '@calepin/shared'
import { useNoteRevisions, type HistoryState } from '@/composables/useNoteRevisions'
import { matchesNote, type RestoreProblem } from '@/helpers/note_revisions'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import RevisionDiff from './RevisionDiff.vue'
import RevisionList from './RevisionList.vue'

/**
 * History of the open note (SPEC §8.4): revisions, diff with the current
 * note, restore and undo of the restore. Needs the server.
 */
interface Props {
  note: Note
}

const props = defineProps<Props>()
const { t } = useI18n()
const history = useNoteRevisions(toRef(props, 'note'))
const { revisions, state, selectedId, selected, detailFailed, busy, problem, notice, canUndo } = history

const messages: Record<Exclude<HistoryState, 'ready'>, string> = {
  loading: 'sync.history.loading',
  offline: 'sync.history.offline',
  notOnServer: 'sync.history.notOnServer',
  error: 'sync.history.error',
}
const message = computed(() => (state.value === 'ready' ? null : messages[state.value]))
const canRestore = computed(() => Boolean(selected.value && !matchesNote(selected.value, props.note)))
const noticeText = computed(() => (notice.value ? t(`sync.history.${notice.value}`) : ''))
const problemMessages: Record<RestoreProblem, string> = {
  busy: 'sync.history.restoreBusy',
  network: 'sync.history.restoreNetwork',
  notFound: 'sync.history.restoreNotFound',
  error: 'sync.history.restoreFailed',
}

onMounted(history.load)
</script>

<template>
  <div class="flex flex-col gap-4" data-testid="revision-history">
    <BaseAlert v-if="message" :tone="state === 'error' ? 'error' : 'info'">{{ t(message) }}</BaseAlert>
    <p v-else-if="revisions.length === 0" class="text-sm text-cocoa-soft">{{ t('sync.history.empty') }}</p>
    <div v-else class="grid min-h-0 gap-4 md:grid-cols-3">
      <RevisionList
        class="max-h-96 overflow-y-auto"
        :revisions="revisions"
        :selected-id="selectedId"
        @select="history.select($event)"
      />
      <div class="flex min-w-0 flex-col gap-3 md:col-span-2">
        <BaseAlert v-if="detailFailed" tone="error">{{ t('sync.history.detailFailed') }}</BaseAlert>
        <RevisionDiff v-else-if="selected" :revision="selected" :current="props.note" />
        <div class="flex flex-wrap gap-2">
          <BaseButton
            :disabled="!canRestore"
            :loading="busy"
            @click="selected && history.restore(selected.id)"
          >
            {{ t('sync.history.restore') }}
          </BaseButton>
          <BaseButton v-if="canUndo" variant="secondary" :loading="busy" @click="history.undoRestore()">
            {{ t('sync.history.undoRestore') }}
          </BaseButton>
        </div>
      </div>
    </div>
    <p role="status" aria-live="polite" class="text-sm font-semibold" data-testid="history-notice">
      {{ noticeText }}
    </p>
    <BaseAlert v-if="problem" tone="error" data-testid="restore-problem">{{
      t(problemMessages[problem])
    }}</BaseAlert>
  </div>
</template>
