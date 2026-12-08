<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { NoteStatus } from '@calepin/shared'
import { statusIcons, statusTones } from '@/helpers/note_status'

interface Props {
  status: NoteStatus
}

const props = defineProps<Props>()
const { t } = useI18n()
</script>

<template>
  <span
    v-if="props.status !== 'none'"
    class="inline-flex items-center gap-1 rounded-pill px-2 py-0.5 font-mono text-xs text-cocoa"
    :class="statusTones[props.status]"
  >
    <component :is="statusIcons[props.status]" class="size-3" aria-hidden="true" />
    {{ t(`notes.status.${props.status}`) }}
  </span>
</template>
