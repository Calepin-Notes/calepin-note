<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Copy } from 'lucide-vue-next'
import { useCopy, type CopyKind } from '@/composables/useCopy'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

interface Props {
  label: string
  value: string
  kind: CopyKind
}

const props = defineProps<Props>()
const { t } = useI18n()
const { copy } = useCopy()
</script>

<template>
  <div class="flex flex-col gap-1">
    <span class="text-sm font-semibold text-cocoa">{{ props.label }}</span>
    <div class="flex items-start gap-2 rounded-code bg-white p-2">
      <code
        class="min-w-0 flex-1 font-mono text-xs whitespace-pre-wrap text-cocoa"
        :class="props.kind === 'rule' ? 'break-words' : 'break-all'"
        data-testid="copyable-value"
        >{{ props.value }}</code
      >
      <BaseIconButton
        :label="t('settings.agents.copy', { what: props.label })"
        @click="copy(props.value, props.kind)"
      >
        <Copy class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </div>
  </div>
</template>
