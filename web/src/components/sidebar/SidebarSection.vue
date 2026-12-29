<script setup lang="ts">
import { computed, useId } from 'vue'
import { ChevronDown, ChevronRight } from 'lucide-vue-next'
import { useLayoutStore } from '@/stores/layout'

interface Props {
  title: string
  /**
   * Makes the section foldable from its title; names its folded state,
   * kept on the device.
   */
  collapseId?: string | null
}

const props = withDefaults(defineProps<Props>(), { collapseId: null })
const layout = useLayoutStore()
const contentId = useId()
const collapsed = computed(() => props.collapseId !== null && layout.isSectionCollapsed(props.collapseId))
</script>

<template>
  <section class="flex flex-col">
    <!-- Above the first row while focused: the row would cover the bottom of the focus ring. -->
    <div
      class="flex min-h-7 pointer-coarse:min-h-11 items-center justify-between pl-1.5 focus-within:relative focus-within:z-10"
    >
      <h2 class="min-w-0 flex-1 text-xs font-medium text-ink-soft">
        <button
          v-if="props.collapseId"
          type="button"
          class="flex min-h-7 pointer-coarse:min-h-11 w-full items-center gap-1 text-left hover:text-ink"
          :aria-expanded="!collapsed"
          :aria-controls="contentId"
          @click="layout.toggleSection(props.collapseId)"
        >
          <component
            :is="collapsed ? ChevronRight : ChevronDown"
            class="size-3.5 shrink-0"
            aria-hidden="true"
          />
          {{ props.title }}
        </button>
        <template v-else>{{ props.title }}</template>
      </h2>
      <slot name="action" />
    </div>
    <div v-show="!collapsed" :id="contentId" class="flex flex-col">
      <slot />
    </div>
  </section>
</template>
