<script setup lang="ts">
import { computed, ref, shallowRef, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  pluginListItems,
  type Contribution,
  type PluginListItem,
  type PluginSidebarSection,
} from '@/helpers/plugin_contributions'
import { useRovingList } from '@/composables/useRovingList'
import { useLayoutStore } from '@/stores/layout'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import SidebarItem from '@/components/sidebar/SidebarItem.vue'
import SidebarSection from '@/components/sidebar/SidebarSection.vue'

/**
 * A section a desktop app's plugin adds to the sidebar (#211): its title
 * and the entries it lists, read when the section shows and each time it
 * is unfolded (a plugin's data is not reactive). A section that throws
 * lists nothing. The list is one tab stop, however long the plugin makes it.
 */
interface Props {
  section: Contribution<PluginSidebarSection>
}

const props = defineProps<Props>()
const { t } = useI18n()
const layout = useLayoutStore()
const plugins = usePluginRegistryStore()
const collapseId = computed(() => `plugin:${props.section.key}`)
const items = shallowRef<PluginListItem[]>([])
const hintId = useId()
const list = ref<HTMLElement | null>(null)
const keyboard = useRovingList(list, {
  ids: computed(() => items.value.map((item) => item.id)),
  names: computed(() => items.value.map((item) => item.label)),
  // A plugin's entry is an action: none is the current one.
  activeId: ref(null),
})
const { tabbableId } = keyboard

function read(): void {
  const { owner, value } = props.section
  items.value = pluginListItems(plugins.call(owner, () => value.items()))
}

function choose(item: PluginListItem): void {
  const { owner, value } = props.section
  void plugins.call(owner, () => value.choose(item.id))
}

watch(
  () => layout.isSectionCollapsed(collapseId.value),
  (collapsed) => {
    if (!collapsed) read()
  },
  { immediate: true }
)
</script>

<template>
  <SidebarSection
    :title="props.section.value.title"
    :collapse-id="collapseId"
    :data-plugin="props.section.owner.id"
  >
    <p v-if="items.length === 0" class="pl-1.5 text-xs text-ink-soft">{{ t('plugins.sidebar.empty') }}</p>
    <ul
      v-else
      ref="list"
      class="flex flex-col"
      :aria-label="props.section.value.title"
      :aria-describedby="hintId"
      @keydown="keyboard.onKeydown"
      @focusin="keyboard.onFocusin"
    >
      <li v-for="item in items" :key="item.id">
        <SidebarItem
          :label="item.label"
          :roving-id="item.id"
          :tabbable="item.id === tabbableId"
          @select="choose(item)"
        />
      </li>
    </ul>
    <p v-if="items.length > 0" :id="hintId" class="sr-only">{{ t('notes.sidebar.listHint') }}</p>
  </SidebarSection>
</template>
