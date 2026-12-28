<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useCopy } from '@/composables/useCopy'
import BaseNotice from '@/components/base/BaseNotice.vue'

const { t } = useI18n()
const { notice } = useCopy()
</script>

<template>
  <BaseNotice :text="notice ? t(`app.copy.${notice}`) : ''" data-testid="copy-notice" />
</template>
