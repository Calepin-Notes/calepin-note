<script setup lang="ts">
import { onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useSearchStore } from '@/stores/search'
import BaseSearchField from '@/components/base/BaseSearchField.vue'

/**
 * Search field of the note list (SPEC §8.5): searches the current view;
 * Escape or the clear button empties it.
 */
const { t } = useI18n()
const search = useSearchStore()
const input = ref<InstanceType<typeof BaseSearchField> | null>(null)
const hintId = useId()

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
  <div role="search" data-testid="note-search" data-tour="search">
    <BaseSearchField
      ref="input"
      v-model="search.query"
      :label="t('notes.search.label')"
      :placeholder="t('notes.search.placeholder')"
      :clear-label="t('notes.search.clear')"
      :aria-describedby="hintId"
      @keydown.esc="onEscape"
    />
    <span :id="hintId" class="sr-only">{{ t('notes.search.hint') }}</span>
  </div>
</template>
