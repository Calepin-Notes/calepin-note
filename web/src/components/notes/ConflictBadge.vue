<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { TriangleAlert } from 'lucide-vue-next'
import BaseBadge from '@/components/base/BaseBadge.vue'

/** « Conflit » pill on a conflict copy (SPEC §6): icon and text, not color alone. */
const { t } = useI18n()
</script>

<template>
  <BaseBadge tone="warning" :icon="TriangleAlert" data-testid="conflict-badge">
    {{ t('notes.conflict.badge') }}
  </BaseBadge>
</template>
