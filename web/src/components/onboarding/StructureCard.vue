<script setup lang="ts">
import { computed, useId, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FilledStarterPack } from '@/helpers/starter_plan'
import type { StarterNotebook } from '@/onboarding/starter_content'
import TagChip from '@/components/notes/TagChip.vue'

/**
 * A starter structure of the first-launch assistant (SPEC §8.6): a card
 * with a checkbox, an icon, a title, one line of description, and what it
 * creates. The `field` slot holds what the checked card asks for (the
 * notebook name of the project-based structure).
 */
interface Props {
  /** The structure, tokens already replaced: its names are shown as they will be created. */
  pack: FilledStarterPack
  title: string
  description: string
  icon: Component
}

const props = defineProps<Props>()
const checked = defineModel<boolean>('checked', { required: true })
const { t } = useI18n()
const descriptionId = useId()

/** Notebook names, a nested one after its parent ("Product › Bugs"). */
function notebookNames(notebooks: readonly StarterNotebook[], parent: string | null = null): string[] {
  return notebooks.flatMap((notebook) => {
    const name = parent === null ? notebook.name : `${parent} › ${notebook.name}`
    return [name, ...notebookNames(notebook.children ?? [], notebook.name)]
  })
}

const notebooks = computed(() => notebookNames(props.pack.notebooks))
</script>

<template>
  <div
    class="flex flex-col gap-2 rounded-card border bg-white p-3"
    :class="checked ? 'border-coral-deep' : 'border-outline'"
    :data-testid="`structure-${props.pack.id}`"
  >
    <label class="flex cursor-pointer items-start gap-3 pointer-coarse:min-h-11">
      <input
        v-model="checked"
        type="checkbox"
        :aria-describedby="descriptionId"
        class="mt-1 size-4 shrink-0 cursor-pointer accent-coral-deep"
      />
      <component :is="props.icon" class="mt-0.5 size-5 shrink-0 text-cocoa" aria-hidden="true" />
      <span class="flex min-w-0 flex-col">
        <span class="text-ui font-semibold text-cocoa">{{ props.title }}</span>
        <span :id="descriptionId" class="text-sm text-cocoa-soft">{{ props.description }}</span>
      </span>
    </label>
    <dl class="flex flex-col gap-1 pl-7 text-sm">
      <div class="flex flex-wrap gap-x-2">
        <dt class="font-semibold text-cocoa-soft">{{ t('onboarding.structures.notebooks') }}</dt>
        <dd class="min-w-0 text-cocoa" data-testid="structure-notebooks">{{ notebooks.join(', ') }}</dd>
      </div>
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <dt class="font-semibold text-cocoa-soft">{{ t('onboarding.structures.tags') }}</dt>
        <dd class="flex flex-wrap gap-1" data-testid="structure-tags">
          <TagChip v-for="tag in props.pack.tags" :key="tag.key" :tag="tag" />
        </dd>
      </div>
      <div class="flex flex-wrap gap-x-2">
        <dt class="font-semibold text-cocoa-soft">{{ t('onboarding.structures.templates') }}</dt>
        <dd class="min-w-0 text-cocoa" data-testid="structure-templates">
          {{ props.pack.templates.map((template) => template.title).join(', ') }}
        </dd>
      </div>
    </dl>
    <div v-if="checked && $slots.field" class="pl-7"><slot name="field" /></div>
  </div>
</template>
