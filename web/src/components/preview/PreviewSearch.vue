<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, ChevronUp, X } from 'lucide-vue-next'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

interface Props {
  count: number
  current: number
}

const props = defineProps<Props>()
const emit = defineEmits<{ next: []; previous: []; close: [] }>()
const query = defineModel<string>({ required: true })
const { t } = useI18n()
const input = ref<HTMLInputElement | null>(null)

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
  <div
    role="search"
    class="flex items-center gap-1 rounded-control border border-control bg-surface px-2 outline-offset-1 outline-accent-strong has-[input:focus-visible]:outline-2"
    data-testid="preview-search"
  >
    <input
      ref="input"
      v-model="query"
      type="search"
      :aria-label="t('editor.preview.search')"
      :placeholder="t('editor.preview.search')"
      class="min-h-7 pointer-coarse:min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none"
      @keydown="onKeydown"
    />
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
  </div>
</template>
