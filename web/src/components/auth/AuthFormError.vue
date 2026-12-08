<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import BaseAlert from '@/components/base/BaseAlert.vue'

interface Props {
  messageKey: string | null
}

const props = defineProps<Props>()
const { t } = useI18n()
</script>

<template>
  <BaseAlert v-if="props.messageKey" tone="error">{{ t(props.messageKey) }}</BaseAlert>
</template>
