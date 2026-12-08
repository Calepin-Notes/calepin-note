<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RotateCcw } from 'lucide-vue-next'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

interface Props {
  pending: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()
</script>

<template>
  <div class="flex flex-col items-start gap-3" data-testid="library-error">
    <BaseAlert tone="error">{{ t('app.library.loadError') }}</BaseAlert>
    <BaseButton variant="secondary" :loading="props.pending" @click="emit('retry')">
      <RotateCcw class="size-4" aria-hidden="true" />
      {{ t('app.library.retry') }}
    </BaseButton>
  </div>
</template>
