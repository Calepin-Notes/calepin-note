<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Check, FilePlus, FileText, LayoutTemplate } from 'lucide-vue-next'
import type { TemplateChoice, TemplateChoiceGroup } from '@/helpers/template_choices'
import { useTemplatesStore } from '@/stores/templates'

interface Props {
  /** Id prefix shared with the search combobox (`-list`, `-option-<n>`). */
  baseId: string
  groups: readonly TemplateChoiceGroup[]
  /** Choices in display order: `active` indexes it. */
  flat: readonly TemplateChoice[]
  active: number
}

const props = defineProps<Props>()
const emit = defineEmits<{ highlight: [index: number]; use: [] }>()

/**
 * Listbox of the template picker: the user's choices, then the gallery by
 * theme (one labelled group each). Headings show only when the gallery is
 * in the list; gallery entries the user already copied are marked.
 */
const { t } = useI18n()
const templates = useTemplatesStore()

const indexOf = (choice: TemplateChoice) => props.flat.indexOf(choice)
const showHeadings = () => props.groups.some((group) => group.theme !== null)
const heading = (group: TemplateChoiceGroup) =>
  group.theme === null
    ? t('templates.picker.mine')
    : t('templates.picker.galleryGroup', { theme: t(`templates.gallery.themes.${group.theme}`) })
const icon = (choice: TemplateChoice) =>
  choice.kind === 'blank' ? FilePlus : choice.kind === 'template' ? FileText : LayoutTemplate
const added = (choice: TemplateChoice) =>
  choice.kind === 'catalog' && templates.catalogKeys.has(choice.entry.key)
</script>

<template>
  <ul
    :id="`${props.baseId}-list`"
    role="listbox"
    :aria-label="t('templates.picker.list')"
    class="flex max-h-96 flex-col gap-1 overflow-y-auto"
  >
    <li v-for="group in props.groups" :key="group.id" role="none">
      <span
        v-if="showHeadings()"
        :id="`${props.baseId}-${group.id}`"
        role="presentation"
        aria-hidden="true"
        class="block px-3 pt-2 pb-1 text-xs font-semibold text-cocoa-soft"
        >{{ heading(group) }}</span
      >
      <ul
        role="group"
        :aria-labelledby="showHeadings() ? `${props.baseId}-${group.id}` : undefined"
        class="flex flex-col gap-1"
        :data-testid="`template-group-${group.id}`"
      >
        <li
          v-for="choice in group.choices"
          :id="`${props.baseId}-option-${indexOf(choice)}`"
          :key="choice.id"
          role="option"
          :aria-selected="indexOf(choice) === props.active"
          class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 font-semibold text-cocoa -outline-offset-2 hover:bg-butter aria-selected:bg-butter aria-selected:outline-2 aria-selected:outline-coral-deep"
          @click="emit('highlight', indexOf(choice))"
          @dblclick="emit('use')"
        >
          <component :is="icon(choice)" class="size-4 shrink-0 text-cocoa-soft" aria-hidden="true" />
          <span class="truncate">{{ choice.title }}</span>
          <span
            v-if="added(choice)"
            class="ml-auto inline-flex shrink-0 items-center gap-1 rounded-pill bg-success-tint px-1.5 font-mono text-xs"
            data-testid="choice-added"
          >
            <Check class="size-3" aria-hidden="true" />
            {{ t('templates.gallery.added') }}
          </span>
        </li>
      </ul>
    </li>
  </ul>
</template>
