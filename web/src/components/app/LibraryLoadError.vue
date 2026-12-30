<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { RotateCcw } from 'lucide-vue-next'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

/**
 * The notes cannot be shown: another try may help, unless a newer version of
 * the app took the local database over (`outdated`), where only a reload does.
 */
interface Props {
  pending: boolean
  outdated?: boolean
}

const props = withDefaults(defineProps<Props>(), { outdated: false })
const emit = defineEmits<{ retry: [] }>()
const { t } = useI18n()

function reload(): void {
  window.location.reload()
}
</script>

<template>
  <div class="flex flex-col items-start gap-3" data-testid="library-error">
    <template v-if="props.outdated">
      <BaseAlert tone="error">{{ t('app.library.outdated') }}</BaseAlert>
      <BaseButton @click="reload">{{ t('app.startup.reload') }}</BaseButton>
    </template>
    <template v-else>
      <BaseAlert tone="error">{{ t('app.library.loadError') }}</BaseAlert>
      <BaseButton variant="secondary" :loading="props.pending" @click="emit('retry')">
        <RotateCcw class="size-4" aria-hidden="true" />
        {{ t('app.library.retry') }}
      </BaseButton>
    </template>
  </div>
</template>
