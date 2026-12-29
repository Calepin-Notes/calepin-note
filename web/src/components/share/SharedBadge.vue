<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Link } from 'lucide-vue-next'
import BaseBadge from '@/components/base/BaseBadge.vue'

/** « Shared » pill of a note that has an active public link (SPEC §8.8): icon and text, not color alone. */
const { t } = useI18n()
</script>

<template>
  <BaseBadge :icon="Link" data-testid="shared-badge">{{ t('share.badge') }}</BaseBadge>
</template>
