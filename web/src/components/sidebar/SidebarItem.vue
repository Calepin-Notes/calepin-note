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
}

const props = withDefaults(defineProps<Props>(), { active: false, count: null, treeIdPrefix: null })
const emit = defineEmits<{ select: [] }>()
const { t } = useI18n()
</script>

<template>
  <div
    class="flex min-h-11 items-center gap-1 rounded-control pr-1 transition-colors"
    :class="props.active ? 'bg-white text-cocoa' : 'text-cocoa hover:bg-white/60'"
  >
    <slot name="before" />
    <button
      type="button"
      class="flex min-h-11 min-w-0 flex-1 items-center gap-2 pl-2 text-left text-sm"
      :class="{ 'font-semibold': props.active }"
      :aria-current="props.active && !props.treeIdPrefix ? 'page' : undefined"
      :tabindex="props.treeIdPrefix ? -1 : undefined"
      @click="emit('select')"
    >
      <slot name="icon" />
      <span :id="props.treeIdPrefix ? `${props.treeIdPrefix}-label` : undefined" class="truncate">{{
        props.label
      }}</span>
      <slot name="badge" />
      <template v-if="props.count !== null">
        <span class="ml-auto font-mono text-xs text-cocoa-soft" aria-hidden="true">{{ props.count }}</span>
        <span :id="props.treeIdPrefix ? `${props.treeIdPrefix}-count` : undefined" class="sr-only">{{
          t('notes.list.count', props.count)
        }}</span>
      </template>
    </button>
    <slot name="after" />
  </div>
</template>
