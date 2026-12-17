<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  pluginListItems,
  type Contribution,
  type PluginListItem,
  type PluginSidebarSection,
} from '@/helpers/plugin_contributions'
import { useLayoutStore } from '@/stores/layout'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import SidebarItem from '@/components/sidebar/SidebarItem.vue'
import SidebarSection from '@/components/sidebar/SidebarSection.vue'

/**
 * A section a desktop app's plugin adds to the sidebar (#211): its title
 * and the entries it lists, read when the section shows and each time it
 * is unfolded (a plugin's data is not reactive). A section that throws
 * lists nothing.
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
    <p v-if="items.length === 0" class="pl-1.5 text-xs text-cocoa-soft">{{ t('plugins.sidebar.empty') }}</p>
    <ul v-else class="flex flex-col">
      <li v-for="item in items" :key="item.id">
        <SidebarItem :label="item.label" @select="choose(item)" />
      </li>
    </ul>
  </SidebarSection>
</template>
