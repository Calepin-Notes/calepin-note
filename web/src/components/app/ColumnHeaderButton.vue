<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, PanelLeftClose, PanelLeftOpen } from 'lucide-vue-next'
import type { ColumnId } from '@/helpers/layout'
import { useLayoutStore } from '@/stores/layout'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Button at the top of a column, about the column to its left (SPEC §8.1):
 * folds or unfolds it side by side, or goes back to it on a phone, where
 * the columns are stacked.
 */
interface Props {
  /** The column to the left. */
  column: ColumnId
  /** Phone layout: a back button. */
  stacked: boolean
}

const props = defineProps<Props>()
const emit = defineEmits<{ back: [] }>()
const { t } = useI18n()
const layout = useLayoutStore()

const labels: Record<ColumnId, { back: string; show: string; hide: string }> = {
  sidebar: {
    back: 'notes.layout.backToSidebar',
    show: 'notes.layout.showSidebar',
    hide: 'notes.layout.hideSidebar',
  },
  list: { back: 'notes.layout.backToList', show: 'notes.layout.showList', hide: 'notes.layout.hideList' },
}

const collapsed = computed(() => layout.columns[props.column].collapsed)
const label = computed(() => {
  const keys = labels[props.column]
  if (props.stacked) return t(keys.back)
  return t(collapsed.value ? keys.show : keys.hide)
})
const icon = computed(() => {
  if (props.stacked) return ChevronLeft
  return collapsed.value ? PanelLeftOpen : PanelLeftClose
})

function onClick(): void {
  if (props.stacked) emit('back')
  else layout.toggle(props.column)
}
</script>

<template>
  <BaseIconButton :label="label" class="self-start" @click="onClick">
    <component :is="icon" class="size-4" aria-hidden="true" />
  </BaseIconButton>
</template>
