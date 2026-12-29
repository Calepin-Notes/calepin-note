<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronUp, X } from 'lucide-vue-next'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BaseSearchField from '@/components/base/BaseSearchField.vue'

interface Props {
  count: number
  current: number
}

const props = defineProps<Props>()
const emit = defineEmits<{ next: []; previous: []; close: [] }>()
const query = defineModel<string>({ required: true })
const { t } = useI18n()
const input = ref<InstanceType<typeof BaseSearchField> | null>(null)

const status = computed(() => {
  if (query.value === '') return ''
  if (props.count === 0) return t('editor.preview.noMatches')
  return t('editor.preview.matches', { current: props.current + 1, total: props.count })
})

onMounted(async () => {
  await nextTick()
  input.value?.focus()
})

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') return emit('close')
  if (event.key !== 'Enter') return
  event.preventDefault()
  if (event.shiftKey) emit('previous')
  else emit('next')
}
</script>

<template>
  <div role="search" data-testid="preview-search">
    <BaseSearchField
      ref="input"
      v-model="query"
      :label="t('editor.preview.search')"
      :placeholder="t('editor.preview.search')"
      @keydown="onKeydown"
    >
      <span class="shrink-0 text-xs text-ink-soft" aria-live="polite">
        {{ status }}
      </span>
      <BaseIconButton
        :label="t('editor.preview.searchPrevious')"
        :disabled="props.count === 0"
        @click="emit('previous')"
      >
        <ChevronUp class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton
        :label="t('editor.preview.searchNext')"
        :disabled="props.count === 0"
        @click="emit('next')"
      >
        <ChevronDown class="size-4" aria-hidden="true" />
      </BaseIconButton>
      <BaseIconButton :label="t('editor.preview.searchClose')" @click="emit('close')">
        <X class="size-4" aria-hidden="true" />
      </BaseIconButton>
    </BaseSearchField>
  </div>
</template>
