<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { diffLines, hasChanges, type DiffLine } from '@/helpers/line_diff'

/**
 * Line diff from a revision to the current note: removed lines exist only
 * in the revision, added ones only in the note. Each line carries a −/+
 * marker and a screen-reader label besides its color.
 */
interface Content {
  title: string
  body: string
}

interface Props {
  revision: Content
  current: Content
}

const props = defineProps<Props>()
const { t } = useI18n()

const lines = computed(() => diffLines(props.revision.body, props.current.body))
const titleChanged = computed(() => props.revision.title !== props.current.title)
const changed = computed(() => titleChanged.value || hasChanges(lines.value))

const markers: Record<DiffLine['kind'], string> = { same: ' ', added: '+', removed: '−' }
const tones: Record<DiffLine['kind'], string> = { same: '', added: 'bg-mint/40', removed: 'bg-rose/50' }
const labels: Partial<Record<DiffLine['kind'], string>> = {
  added: 'sync.history.addedLine',
  removed: 'sync.history.removedLine',
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-2" data-testid="revision-diff">
    <p class="flex flex-wrap gap-3 font-mono text-xs text-cocoa-soft">
      <span class="rounded-tile bg-rose/50 px-2 text-cocoa">{{ t('sync.history.legendRemoved') }}</span>
      <span class="rounded-tile bg-mint/40 px-2 text-cocoa">{{ t('sync.history.legendAdded') }}</span>
    </p>
    <p v-if="titleChanged" class="text-sm" data-testid="revision-title">
      {{ t('sync.history.titleChanged', { title: props.revision.title || t('notes.list.untitled') }) }}
    </p>
    <p v-if="!changed" class="text-sm text-cocoa-soft">{{ t('sync.history.noChanges') }}</p>
    <ol
      v-if="lines.length > 0"
      :aria-label="t('sync.history.diffLabel')"
      class="max-h-96 overflow-auto rounded-control border-2 border-outline bg-white py-2 font-mono text-xs"
    >
      <li
        v-for="(line, index) in lines"
        :key="`${index}-${line.kind}`"
        class="flex gap-2 px-3"
        :class="tones[line.kind]"
        :data-kind="line.kind"
      >
        <span class="w-3 shrink-0 select-none" aria-hidden="true">{{ markers[line.kind] }}</span>
        <span v-if="labels[line.kind]" class="sr-only">{{ t(labels[line.kind] ?? '') }}</span>
        <span class="min-w-0 break-words whitespace-pre-wrap">{{ line.text || ' ' }}</span>
      </li>
    </ol>
  </div>
</template>
