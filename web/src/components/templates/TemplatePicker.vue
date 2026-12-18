<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { defaultLocale, isLocale } from '@calepin/shared'
import { isComposingKey } from '@/helpers/keyboard'
import { settingsRoute } from '@/helpers/settings_tabs'
import { templateChoices, type TemplateChoice } from '@/helpers/template_choices'
import { useActiveOption } from '@/composables/useActiveOption'
import { useNoteActions } from '@/composables/useNoteActions'
import {
  applyTemplateErrorKeys,
  useNoteTemplates,
  type ApplyTemplateResult,
} from '@/composables/useNoteTemplates'
import { useNavigationStore } from '@/stores/navigation'
import { useTemplatesStore } from '@/stores/templates'
import { templateCatalog } from '@/templates_catalog/catalog'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import { LazyNotePreview } from '@/components/lazy'
import TemplateChoiceList from './TemplateChoiceList.vue'

/**
 * Template picker (SPEC §8.6): search, list and preview of the rendered
 * note. Opened by Ctrl/Cmd+T (a new note) or by an empty note's button
 * (that note is filled), through `templates.openPicker`. Opened by the
 * "New note" button, it offers a blank note first. After the user's
 * templates come the gallery's, by theme, unless the user hid them: using
 * one creates the note without copying it, "Add to my templates" copies it.
 * The search field is a combobox: the focus stays in it, arrows move the
 * highlighted option. Mounted with the notes screen (like the shortcuts
 * that open it), and closed when it goes away.
 */
const { t, locale } = useI18n()
const templates = useTemplatesStore()
const navigation = useNavigationStore()
const { render, applyTemplate, applyCatalogEntry } = useNoteTemplates()
const { createNote } = useNoteActions()

const query = ref('')
const applying = ref(false)
/** A gallery entry is being copied: a second click makes no second copy. */
const adding = ref(false)
/** Why the chosen template could not be used; the picker stays open. */
const errorKey = ref<string | null>(null)
/** Announced to screen readers once a gallery entry was copied. */
const notice = ref('')
const id = useId()
const templatesRoute = settingsRoute('notes', 'templates')

const open = computed({
  get: () => templates.pickerOpen,
  set: (isOpen: boolean) => (isOpen ? templates.openPicker(templates.pickerNoteId) : templates.closePicker()),
})

const gallery = computed(() =>
  templates.showGallery ? templateCatalog[isLocale(locale.value) ? locale.value : defaultLocale] : []
)
const hasChoices = computed(() => templates.all.length > 0 || gallery.value.length > 0)
const choices = computed(() =>
  templateChoices({
    blankTitle: templates.pickerOffersBlank ? t('templates.picker.blank') : null,
    templates: templates.all,
    gallery: gallery.value,
    query: query.value,
    themeLabel: (theme) => t(`templates.gallery.themes.${theme}`),
  })
)
const matches = computed(() => choices.value.flat)
const { active, onArrow } = useActiveOption(matches, { keyOf: (choice) => choice.id, resetOn: query })
const selected = computed<TemplateChoice | null>(() => matches.value[active.value] ?? null)
const preview = computed(() => {
  const choice = selected.value
  if (choice?.kind === 'template') return render(choice.template)
  return choice?.kind === 'catalog' ? render(choice.entry) : null
})

watch(open, async (isOpen) => {
  errorKey.value = isOpen ? templates.pickerErrorKey : null
  if (!isOpen) return
  query.value = ''
  // After the highlight went back to the first option for the cleared query.
  await nextTick()
  const firstGallery = matches.value.findIndex((choice) => choice.kind === 'catalog')
  active.value = templates.pickerStartsOnGallery && firstGallery >= 0 ? firstGallery : 0
})

onBeforeUnmount(() => templates.closePicker())

// The list scrolls: the highlighted option stays visible while the arrows move it.
watch([active, open], async () => {
  await nextTick()
  document.getElementById(`${id}-option-${active.value}`)?.scrollIntoView?.({ block: 'nearest' })
})

/** Up and down arrows move the selection while typing; Enter uses it (not while composing text). */
function onKeydown(event: KeyboardEvent): void {
  if (onArrow(event) || event.key !== 'Enter' || isComposingKey(event)) return
  event.preventDefault()
  void use()
}

async function use(): Promise<void> {
  const choice = selected.value
  if (!choice || applying.value) return
  applying.value = true
  errorKey.value = null
  try {
    errorKey.value = choice.kind === 'blank' ? await createBlank() : errorOf(await applyChoice(choice))
  } catch {
    // A local database error: nothing was written, the user may try again.
    errorKey.value = 'templates.picker.errors.failed'
  } finally {
    applying.value = false
  }
}

function applyChoice(choice: Exclude<TemplateChoice, { kind: 'blank' }>): Promise<ApplyTemplateResult> {
  return choice.kind === 'template' ? applyTemplate(choice.template.id) : applyCatalogEntry(choice.entry)
}

/** Message to show when the template could not be used. */
function errorOf(result: ApplyTemplateResult): string | null {
  return result.status === 'applied' ? null : applyTemplateErrorKeys[result.status]
}

/** Creates and opens a blank note, like "New note" without templates. */
async function createBlank(): Promise<string | null> {
  if (!navigation.newNoteNotebook) return 'templates.picker.errors.noNotebook'
  await createNote()
  templates.closePicker()
  return null
}

async function addSelected(): Promise<void> {
  const choice = selected.value
  if (choice?.kind !== 'catalog' || adding.value) return
  adding.value = true
  errorKey.value = null
  // Cleared first: a status region whose text does not change is not read again.
  notice.value = ''
  try {
    await templates.addFromCatalog(choice.entry)
    notice.value = t('templates.gallery.addedNotice', { title: choice.entry.title })
  } catch {
    errorKey.value = 'templates.gallery.addFailed'
  } finally {
    adding.value = false
  }
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('templates.picker.title')" size="wide">
    <div v-if="!hasChoices" class="flex flex-col items-start gap-3" data-testid="template-picker-empty">
      <p class="text-sm text-cocoa-soft">{{ t('templates.picker.empty') }}</p>
      <BaseButton variant="secondary" :to="templatesRoute" @click="templates.closePicker()">
        {{ t('templates.picker.openSettings') }}
      </BaseButton>
    </div>
    <BaseAlert v-if="errorKey" tone="error" class="mb-4" data-testid="template-picker-error">{{
      t(errorKey)
    }}</BaseAlert>
    <div v-if="hasChoices" class="flex flex-col gap-3 md:flex-row" data-testid="template-picker">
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
        <TemplateChoiceList
          v-else
          :base-id="id"
          :groups="choices.groups"
          :flat="matches"
          :active="active"
          @highlight="active = $event"
          @use="use"
        />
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
    <p class="sr-only" role="status" data-testid="template-picker-notice">{{ notice }}</p>
    <template #actions>
      <BaseButton variant="secondary" @click="templates.closePicker()">{{
        t('templates.picker.cancel')
      }}</BaseButton>
      <BaseButton
        v-if="selected?.kind === 'catalog'"
        variant="secondary"
        :loading="adding"
        @click="addSelected"
      >
        {{ t('templates.gallery.add') }}
      </BaseButton>
      <BaseButton v-if="hasChoices" :disabled="!selected" :loading="applying" @click="use">
        {{ selected?.kind === 'blank' ? t('templates.picker.createBlank') : t('templates.picker.use') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
