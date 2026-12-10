<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUpDown } from 'lucide-vue-next'
import { sortModes, type SortMode } from '@/helpers/note_filters'
import BaseMenu from '@/components/base/BaseMenu.vue'

/** Compact sort button of the note list: it shows the current order. */
const mode = defineModel<SortMode>({ required: true })
const { t } = useI18n()

const items = computed(() =>
  sortModes.map((key) => ({
    key,
    label: t(`notes.list.sortModes.${key}`),
    checked: key === mode.value,
  }))
)

function choose(key: string) {
  const chosen = sortModes.find((candidate) => candidate === key)
  if (chosen) mode.value = chosen
}
</script>

<template>
  <BaseMenu
    class="self-start"
    :label="t('notes.list.sort')"
    :items="items"
    variant="text"
    align="left"
    data-testid="note-sort"
    @select="choose"
  >
    <template #trigger>
      <ArrowUpDown class="size-3.5" aria-hidden="true" />
      {{ t(`notes.list.sortModes.${mode}`) }}
    </template>
  </BaseMenu>
</template>
