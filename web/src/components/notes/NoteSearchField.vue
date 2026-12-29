<script setup lang="ts">
import { onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search, X } from 'lucide-vue-next'
import { useSearchStore } from '@/stores/search'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Search field of the note list (SPEC §8.5): searches the current view;
 * Escape or the clear button empties it.
 */
const { t } = useI18n()
const search = useSearchStore()
const input = ref<HTMLInputElement | null>(null)
const hintId = useId()

function clear(): void {
  search.clear()
  input.value?.focus()
}

function onEscape(event: KeyboardEvent): void {
  if (search.query === '') return
  event.preventDefault()
  event.stopPropagation()
  search.clear()
}

/**
 * Takes the focus asked for by the shortcut or the palette, also when the
 * request came before this field was shown (note list hidden until then).
 */
function takeRequestedFocus(): void {
  if (!search.focusPending || !input.value) return
  input.value.focus()
  input.value.select()
  search.focusTaken()
}

onMounted(takeRequestedFocus)
watch(() => search.focusPending, takeRequestedFocus, { flush: 'post' })
</script>

<template>
  <div
    role="search"
    class="flex items-center gap-1 rounded-control border border-control bg-surface pl-2.5 outline-offset-1 outline-accent-strong has-[input:focus-visible]:outline-2"
    data-testid="note-search"
    data-tour="search"
  >
    <Search class="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
    <input
      ref="input"
      v-model="search.query"
      type="text"
      enterkeyhint="search"
      autocomplete="off"
      spellcheck="false"
      :aria-label="t('notes.search.label')"
      :aria-describedby="hintId"
      :placeholder="t('notes.search.placeholder')"
      class="min-h-7 pointer-coarse:min-h-11 min-w-0 flex-1 bg-transparent text-ui text-ink outline-none"
      @keydown.esc="onEscape"
    />
    <span :id="hintId" class="sr-only">{{ t('notes.search.hint') }}</span>
    <BaseIconButton v-if="search.query !== ''" :label="t('notes.search.clear')" @click="clear">
      <X class="size-4" aria-hidden="true" />
    </BaseIconButton>
  </div>
</template>
