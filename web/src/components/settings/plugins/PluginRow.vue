<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { PluginEntry } from '@/helpers/desktop_plugins'
import type { PluginRunState } from '@/helpers/plugin_loader'
import {
  canForgetPlugin,
  canTogglePlugin,
  isPluginApproved,
  pluginKey,
  pluginManifest,
  pluginStateLabel,
} from '@/helpers/plugin_settings'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'

/** One folder of `plugins/` in Settings › Plugins (issue #210). */
interface Props {
  entry: PluginEntry
  run?: PluginRunState
}

const props = withDefaults(defineProps<Props>(), { run: undefined })
const emit = defineEmits<{ toggle: [on: boolean]; forget: [] }>()
const { t } = useI18n()

const manifest = computed(() => pluginManifest(props.entry))
const name = computed(() => manifest.value?.name ?? pluginKey(props.entry))
const approved = computed({
  get: () => isPluginApproved(props.entry),
  set: (on: boolean) => emit('toggle', on),
})
const stateText = computed(() => {
  const { key, params, reason } = pluginStateLabel(props.entry, props.run)
  const reasonText = reason ? { reason: t(`settings.plugins.reason.${reason}`) } : {}
  return t(`settings.plugins.state.${key}`, { ...params, ...reasonText })
})
</script>

<template>
  <li
    class="flex flex-col gap-1 border-t border-outline pt-3 first:border-t-0 first:pt-0"
    :data-testid="`plugin-${pluginKey(props.entry)}`"
  >
    <p class="flex flex-wrap items-baseline gap-x-2">
      <span class="font-semibold text-cocoa">{{ name }}</span>
      <span v-if="manifest" class="text-sm text-cocoa-soft">
        {{ t('settings.plugins.version', { version: manifest.version }) }}
      </span>
      <span v-if="manifest?.author" class="text-sm text-cocoa-soft">
        {{ t('settings.plugins.byAuthor', { author: manifest.author }) }}
      </span>
    </p>
    <p v-if="manifest?.description" class="text-sm text-cocoa-soft">{{ manifest.description }}</p>
    <BaseToggle
      v-if="canTogglePlugin(props.entry)"
      v-model="approved"
      :label="t('settings.plugins.toggle', { name })"
    />
    <p class="text-sm text-cocoa" data-testid="plugin-state">{{ stateText }}</p>
    <div v-if="canForgetPlugin(props.entry)">
      <BaseButton variant="secondary" @click="emit('forget')">{{
        t('settings.plugins.forget', { name })
      }}</BaseButton>
    </div>
  </li>
</template>
