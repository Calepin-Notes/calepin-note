<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import type { ConflictEntry } from '@/db/database'
import { useNavigationStore } from '@/stores/navigation'
import { useNotesStore } from '@/stores/notes'
import { useSyncStore } from '@/stores/sync'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * Banner at the top of an open conflict copy (docs/sync-protocol.md
 * "Conflits dans l'interface"): open the original, or mark it resolved.
 */
interface Props {
  conflict: ConflictEntry
}

const props = defineProps<Props>()
const { t } = useI18n()
const navigation = useNavigationStore()
const notes = useNotesStore()
const sync = useSyncStore()

const original = computed(() => notes.byId.get(props.conflict.entity_id) ?? null)
/** Only a live note outside the trash can be opened from here. */
const originalIsLive = computed(() => Boolean(original.value && original.value.trashed_at === null))
const originalNotice = computed(() => {
  if (originalIsLive.value) return null
  return original.value ? 'notes.conflict.originalTrashed' : 'notes.conflict.originalMissing'
})
</script>

<template>
  <section
    :aria-label="t('notes.conflict.bannerTitle')"
    class="flex flex-col gap-3 rounded-control border-2 border-rose bg-rose/40 px-4 py-3 text-sm"
    data-testid="conflict-banner"
  >
    <p class="flex items-start gap-2">
      <TriangleAlert class="mt-0.5 size-4 shrink-0 text-coral-deep" aria-hidden="true" />
      <span>
        <strong class="font-semibold">{{ t('notes.conflict.bannerTitle') }}</strong>
        {{ t('notes.conflict.bannerBody') }}
      </span>
    </p>
    <p v-if="originalNotice" class="text-cocoa-soft" data-testid="conflict-original-notice">
      {{ t(originalNotice) }}
    </p>
    <div class="flex flex-wrap gap-2">
      <BaseButton
        v-if="originalIsLive"
        variant="secondary"
        @click="navigation.openNoteId = props.conflict.entity_id"
      >
        {{ t('notes.conflict.openOriginal') }}
      </BaseButton>
      <BaseButton @click="sync.markConflictResolved(props.conflict.id)">
        {{ t('notes.conflict.resolve') }}
      </BaseButton>
    </div>
  </section>
</template>
