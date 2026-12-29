<script setup lang="ts">
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import type { FilledStarterPack } from '@/helpers/starter_plan'
import type { StarterNotebook } from '@/onboarding/starter_content'
import BaseChoiceCard from '@/components/base/BaseChoiceCard.vue'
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
  <BaseChoiceCard
    v-model="checked"
    :title="props.title"
    :description="props.description"
    :icon="props.icon"
    :data-testid="`structure-${props.pack.id}`"
  >
    <template #details>
      <dl class="flex flex-col gap-1 text-sm">
        <div class="flex flex-wrap gap-x-2">
          <dt class="font-semibold text-ink-soft">{{ t('onboarding.structures.notebooks') }}</dt>
          <dd class="min-w-0 text-ink" data-testid="structure-notebooks">{{ notebooks.join(', ') }}</dd>
        </div>
        <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
          <dt class="font-semibold text-ink-soft">{{ t('onboarding.structures.tags') }}</dt>
          <dd class="flex flex-wrap gap-1" data-testid="structure-tags">
            <TagChip v-for="tag in props.pack.tags" :key="tag.key" :tag="tag" />
          </dd>
        </div>
        <div class="flex flex-wrap gap-x-2">
          <dt class="font-semibold text-ink-soft">{{ t('onboarding.structures.templates') }}</dt>
          <dd class="min-w-0 text-ink" data-testid="structure-templates">
            {{ props.pack.templates.map((template) => template.title).join(', ') }}
          </dd>
        </div>
      </dl>
      <slot v-if="checked" name="field" />
    </template>
  </BaseChoiceCard>
</template>
