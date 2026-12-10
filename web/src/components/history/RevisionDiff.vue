<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { diffLines, foldDiff, hasChanges, type DiffLine } from '@/helpers/line_diff'

/**
 * Line diff from a revision to the current note: removed lines exist only
 * in the revision, added ones only in the note. Each line carries a −/+
 * marker and a screen-reader label besides its color. Unchanged runs are
 * folded to 3 lines of context, each fold opening on demand.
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
const items = computed(() => foldDiff(lines.value))
const titleChanged = computed(() => props.revision.title !== props.current.title)
const changed = computed(() => titleChanged.value || hasChanges(lines.value))
/** Folds opened by the user, by the index of their first line. */
const opened = ref(new Set<number>())
watch(lines, () => (opened.value = new Set()))

function toggle(start: number): void {
  const next = new Set(opened.value)
  if (!next.delete(start)) next.add(start)
  opened.value = next
}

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
      tabindex="0"
      class="max-h-96 overflow-auto rounded-control border border-outline bg-white py-2 font-mono text-xs outline-none focus-visible:border-coral"
    >
      <template
        v-for="item in items"
        :key="item.kind === 'fold' ? `fold-${item.start}` : `line-${item.index}`"
      >
        <li v-if="item.kind === 'fold'" class="px-3">
          <button
            type="button"
            class="my-0.5 min-h-7 pointer-coarse:min-h-11 w-full rounded-tile bg-butter px-2 text-left text-cocoa-soft hover:text-cocoa"
            :aria-expanded="opened.has(item.start)"
            data-testid="diff-fold"
            @click="toggle(item.start)"
          >
            {{
              t(opened.has(item.start) ? 'sync.history.hideUnchanged' : 'sync.history.showUnchanged', {
                lines: t('sync.history.unchangedLines', item.count),
              })
            }}
          </button>
        </li>
        <template v-if="item.kind === 'fold' && opened.has(item.start)">
          <li
            v-for="(line, offset) in item.lines"
            :key="`folded-${item.start + offset}`"
            class="flex gap-2 px-3"
            data-kind="same"
          >
            <span class="w-3 shrink-0 select-none" aria-hidden="true">{{ markers.same }}</span>
            <span class="min-w-0 break-words whitespace-pre-wrap">{{ line.text || ' ' }}</span>
          </li>
        </template>
        <li
          v-if="item.kind === 'line'"
          class="flex gap-2 px-3"
          :class="tones[item.line.kind]"
          :data-kind="item.line.kind"
        >
          <span class="w-3 shrink-0 select-none" aria-hidden="true">{{ markers[item.line.kind] }}</span>
          <span v-if="labels[item.line.kind]" class="sr-only">{{ t(labels[item.line.kind] ?? '') }}</span>
          <span class="min-w-0 break-words whitespace-pre-wrap">{{ item.line.text || ' ' }}</span>
        </li>
      </template>
    </ol>
  </div>
</template>
