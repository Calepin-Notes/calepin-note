<script setup lang="ts">
import type { NoteStatus, Tag } from '@calepin/shared'
import SharedBadge from '@/components/share/SharedBadge.vue'
import ConflictBadge from './ConflictBadge.vue'
import NoteStatusBadge from './NoteStatusBadge.vue'
import TagChip from './TagChip.vue'

/** Marks of a note in the list: conflict, public link, status, tags. */
interface Props {
  status: NoteStatus
  tags: readonly Tag[]
  conflict: boolean
  shared: boolean
}

const props = defineProps<Props>()
</script>

<template>
  <ConflictBadge v-if="props.conflict" />
  <SharedBadge v-if="props.shared" />
  <NoteStatusBadge :status="props.status" />
  <TagChip v-for="tag in props.tags" :key="tag.id" :tag="tag" />
</template>
