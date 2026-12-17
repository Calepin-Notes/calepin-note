<script setup lang="ts">
import type { Note } from '@calepin/shared'
import { pluginNote, type Contribution, type PluginHeaderButton } from '@/helpers/plugin_contributions'
import { usePluginRegistryStore } from '@/stores/plugin_registry'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import { pluginIconComponents } from './plugin_icons'

/**
 * Buttons the desktop app's plugins add to the editor header (#211): an
 * icon of the fixed list, the plugin's label, and its action called with a
 * copy of the open note (the text being edited).
 */
interface Props {
  note: Note
  body: string
}

const props = defineProps<Props>()
const plugins = usePluginRegistryStore()

function run({ owner, value }: Contribution<PluginHeaderButton>): void {
  void plugins.call(owner, () => value.run(pluginNote(props.note, props.body)))
}
</script>

<template>
  <BaseIconButton
    v-for="button in plugins.headerButtons"
    :key="button.key"
    :label="button.value.label"
    :data-plugin="button.owner.id"
    @click="run(button)"
  >
    <component :is="pluginIconComponents[button.value.icon]" class="size-4" aria-hidden="true" />
  </BaseIconButton>
</template>
