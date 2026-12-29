<script setup lang="ts">
import { useI18n } from 'vue-i18n'

interface Props {
  label: string
  active?: boolean
  count?: number | null
  /**
   * Row of a tree (`role="treeitem"` around it): the tree item takes the
   * focus and tells the state, the button stays for the mouse only. Its
   * label and count get ids from this prefix, for the tree item's name.
   */
  treeIdPrefix?: string | null
  /** Item of a list moved through with the arrows (`useRovingList`): its id there. */
  rovingId?: string | null
  /** Whether the button is a tab stop (`false` for the other items of such a list). */
  tabbable?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  active: false,
  count: null,
  treeIdPrefix: null,
  rovingId: null,
  tabbable: true,
})
const emit = defineEmits<{ select: [] }>()
const { t } = useI18n()
</script>

<template>
  <div
    class="flex min-h-7 pointer-coarse:min-h-11 items-center gap-0.5 rounded-control pr-0.5 transition-colors"
    :class="props.active ? 'bg-selected text-ink' : 'text-ink hover:bg-hover'"
  >
    <slot name="before" />
    <button
      type="button"
      class="flex min-h-7 pointer-coarse:min-h-11 min-w-0 flex-1 items-center gap-1.5 pl-1.5 text-left text-sm"
      :class="{ 'font-semibold': props.active }"
      :aria-current="props.active && !props.treeIdPrefix ? 'page' : undefined"
      :data-roving-id="props.rovingId ?? undefined"
      :tabindex="props.treeIdPrefix || !props.tabbable ? -1 : undefined"
      @click="emit('select')"
    >
      <slot name="icon" />
      <span :id="props.treeIdPrefix ? `${props.treeIdPrefix}-label` : undefined" class="truncate">{{
        props.label
      }}</span>
      <slot name="badge" />
      <template v-if="props.count !== null">
        <span
          class="ml-auto pr-1 font-mono text-xs font-normal text-ink-soft tabular-nums"
          aria-hidden="true"
          data-testid="sidebar-count"
          >{{ props.count }}</span
        >
        <span :id="props.treeIdPrefix ? `${props.treeIdPrefix}-count` : undefined" class="sr-only">{{
          t('notes.list.count', props.count)
        }}</span>
      </template>
    </button>
    <slot name="after" />
  </div>
</template>
