<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { FilePlus, FileText } from 'lucide-vue-next'
import type { Template } from '@calepin/shared'
import { fuzzyFilter } from '@/helpers/fuzzy'
import { isComposingKey } from '@/helpers/keyboard'
import { settingsRoute } from '@/helpers/settings_tabs'
import { useActiveOption } from '@/composables/useActiveOption'
import { useNoteActions } from '@/composables/useNoteActions'
import { applyTemplateErrorKeys, useNoteTemplates } from '@/composables/useNoteTemplates'
import { useNavigationStore } from '@/stores/navigation'
import { useTemplatesStore } from '@/stores/templates'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import { LazyNotePreview } from '@/components/lazy'

/**
 * Template picker (SPEC §8.6): search, list and preview of the rendered
 * note. Opened by Ctrl/Cmd+T (a new note) or by an empty note's button
 * (that note is filled), through `templates.openPicker`. Opened by the
 * "New note" button, it offers a blank note first. The search field
 * is a combobox: the focus stays in it, arrows move the highlighted option.
 * Mounted with the notes screen (like the shortcuts that open it), and
 * closed when it goes away.
 */
const { t } = useI18n()
const templates = useTemplatesStore()
const navigation = useNavigationStore()
const { render, applyTemplate } = useNoteTemplates()
const { createNote } = useNoteActions()

/** A choice of the list: a template, or the blank note (`template: null`). */
interface Choice {
  id: string
  title: string
  template: Template | null
}
const query = ref('')
const applying = ref(false)
/** Why the chosen template could not be used; the picker stays open. */
const errorKey = ref<string | null>(null)
const id = useId()
const templatesRoute = settingsRoute('notes', 'templates')

const open = computed({
  get: () => templates.pickerOpen,
  set: (isOpen: boolean) => (isOpen ? templates.openPicker(templates.pickerNoteId) : templates.closePicker()),
})

const choices = computed<Choice[]>(() => [
  ...(templates.pickerOffersBlank
    ? [{ id: 'blank', title: t('templates.picker.blank'), template: null }]
    : []),
  ...templates.all.map((template) => ({ id: template.id, title: template.title, template })),
])
const matches = computed(() => fuzzyFilter(choices.value, query.value, (choice) => choice.title))
const { active, onArrow } = useActiveOption(matches, { keyOf: (choice) => choice.id, resetOn: query })
const selected = computed(() => matches.value[active.value] ?? null)
const preview = computed(() => (selected.value?.template ? render(selected.value.template) : null))

watch(open, (isOpen) => {
  errorKey.value = null
  if (!isOpen) return
  query.value = ''
  active.value = 0
})

onBeforeUnmount(() => templates.closePicker())

/** Up and down arrows move the selection while typing; Enter uses it (not while composing text). */
function onKeydown(event: KeyboardEvent): void {
  if (onArrow(event) || event.key !== 'Enter' || isComposingKey(event)) return
  event.preventDefault()
  void use()
}

async function use(): Promise<void> {
  if (!selected.value || applying.value) return
  applying.value = true
  errorKey.value = null
  try {
    errorKey.value = selected.value.template
      ? await useTemplate(selected.value.template)
      : await createBlank()
  } catch {
    // A local database error: nothing was written, the user may try again.
    errorKey.value = 'templates.picker.errors.failed'
  } finally {
    applying.value = false
  }
}

/** Message to show when the template could not be used. */
async function useTemplate(template: Template): Promise<string | null> {
  const result = await applyTemplate(template.id)
  return result.status === 'applied' ? null : applyTemplateErrorKeys[result.status]
}

/** Creates and opens a blank note, like "New note" without templates. */
async function createBlank(): Promise<string | null> {
  if (!navigation.newNoteNotebook) return 'templates.picker.errors.noNotebook'
  await createNote()
  templates.closePicker()
  return null
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('templates.picker.title')" size="wide">
    <div
      v-if="templates.all.length === 0"
      class="flex flex-col items-start gap-3"
      data-testid="template-picker-empty"
    >
      <p class="text-sm text-cocoa-soft">{{ t('templates.picker.empty') }}</p>
      <BaseButton
        variant="secondary"
        :to="templatesRoute"
        @click="templates.closePicker()"
      >
        {{ t('templates.picker.openSettings') }}
      </BaseButton>
    </div>
    <BaseAlert v-if="errorKey" tone="error" class="mb-4" data-testid="template-picker-error">{{
      t(errorKey)
    }}</BaseAlert>
    <div
      v-if="templates.all.length > 0"
      class="flex flex-col gap-3 md:flex-row"
      data-testid="template-picker"
    >
      <div class="flex flex-col gap-3 md:w-72 md:shrink-0">
        <div class="flex min-w-0 flex-col gap-1.5">
          <label :for="`${id}-search`" class="text-sm font-semibold">{{
            t('templates.picker.search')
          }}</label>
          <input
            :id="`${id}-search`"
            v-model="query"
            role="combobox"
            autocomplete="off"
            aria-autocomplete="list"
            :aria-expanded="matches.length > 0"
            :aria-controls="matches.length > 0 ? `${id}-list` : undefined"
            :aria-activedescendant="selected ? `${id}-option-${active}` : undefined"
            class="min-h-7 pointer-coarse:min-h-11 w-full min-w-0 rounded-control border border-outline bg-white px-2.5 text-ui pointer-coarse:text-base text-cocoa outline-none focus:border-coral"
            @keydown="onKeydown"
          />
        </div>
        <p v-if="matches.length === 0" class="text-sm text-cocoa-soft">{{ t('templates.picker.noMatch') }}</p>
        <ul
          v-else
          :id="`${id}-list`"
          role="listbox"
          :aria-label="t('templates.picker.list')"
          class="flex flex-col gap-1"
        >
          <li
            v-for="(choice, index) in matches"
            :id="`${id}-option-${index}`"
            :key="choice.id"
            role="option"
            :aria-selected="index === active"
            class="flex min-h-7 pointer-coarse:min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 font-semibold text-cocoa -outline-offset-2 hover:bg-butter aria-selected:bg-butter aria-selected:outline-2 aria-selected:outline-coral"
            @click="active = index"
            @dblclick="use"
          >
            <component
              :is="choice.template ? FileText : FilePlus"
              class="size-4 shrink-0 text-cocoa-soft"
              aria-hidden="true"
            />
            <span class="truncate">{{ choice.title }}</span>
          </li>
        </ul>
      </div>
      <section
        v-if="preview"
        class="flex max-h-96 min-h-48 min-w-0 flex-1 flex-col gap-2 overflow-y-auto rounded-control border border-outline bg-white p-3"
        :aria-label="t('templates.picker.preview')"
        data-testid="template-preview"
      >
        <h3 class="font-display text-base font-semibold text-cocoa">{{ preview.title }}</h3>
        <LazyNotePreview :source="preview.body" read-only />
      </section>
      <p
        v-else-if="selected"
        class="min-w-0 flex-1 rounded-control border border-outline bg-white p-3 text-sm text-cocoa-soft"
        data-testid="template-blank-hint"
      >
        {{ t('templates.picker.blankHint') }}
      </p>
    </div>
    <template #actions>
      <BaseButton variant="secondary" @click="templates.closePicker()">{{
        t('templates.picker.cancel')
      }}</BaseButton>
      <BaseButton v-if="templates.all.length > 0" :disabled="!selected" :loading="applying" @click="use">
        {{ selected && !selected.template ? t('templates.picker.createBlank') : t('templates.picker.use') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
