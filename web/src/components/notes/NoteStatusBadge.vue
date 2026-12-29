<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { NoteStatus } from '@calepin/shared'
import { statusIcons, statusTones } from '@/helpers/note_status'
import BaseBadge from '@/components/base/BaseBadge.vue'

interface Props {
  status: NoteStatus
}

const props = defineProps<Props>()
const { t } = useI18n()
</script>

<template>
  <BaseBadge
    v-if="props.status !== 'none'"
    tone="plain"
    :icon="statusIcons[props.status]"
    :class="statusTones[props.status]"
  >
    {{ t(`notes.status.${props.status}`) }}
  </BaseBadge>
</template>
