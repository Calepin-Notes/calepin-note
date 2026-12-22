<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowUpDown } from 'lucide-vue-next'
import { sortModes, type SortMode } from '@/helpers/note_filters'
import BaseMenu from '@/components/base/BaseMenu.vue'

/**
 * Compact sort button of the note list: it shows the current order, or on a
 * phone an icon that names it.
 */
interface Props {
  iconOnly?: boolean
}

const props = withDefaults(defineProps<Props>(), { iconOnly: false })
const mode = defineModel<SortMode>({ required: true })
const { t } = useI18n()

const modeLabel = computed(() => t(`notes.list.sortModes.${mode.value}`))
/** Visible text of the button: none beside a lone icon, whose name tells it. */
const shownMode = computed(() => (props.iconOnly ? '' : modeLabel.value))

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
    :label="props.iconOnly ? t('notes.list.sortedBy', { mode: modeLabel }) : t('notes.list.sort')"
    :items="items"
    :variant="props.iconOnly ? 'icon' : 'text'"
    :align="props.iconOnly ? 'right' : 'left'"
    data-testid="note-sort"
    @select="choose"
  >
    <template #trigger>
      <ArrowUpDown :class="props.iconOnly ? 'size-4' : 'size-3.5'" aria-hidden="true" />
      {{ shownMode }}
    </template>
  </BaseMenu>
</template>
