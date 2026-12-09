<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { FileText } from 'lucide-vue-next'
import { fuzzyFilter } from '@/helpers/fuzzy'
import { isComposingKey } from '@/helpers/keyboard'
import { useActiveOption } from '@/composables/useActiveOption'
import { useNoteTemplates } from '@/composables/useNoteTemplates'
import { useTemplatesStore } from '@/stores/templates'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import NotePreview from '@/components/preview/NotePreview.vue'

/**
 * Template picker (SPEC §8.6): search, list and preview of the rendered
 * note. Opened by Ctrl/Cmd+T (a new note) or by an empty note's button
 * (that note is filled), through `templates.openPicker`. The search field
 * is a combobox: the focus stays in it, arrows move the highlighted option.
 */
const { t } = useI18n()
const router = useRouter()
const templates = useTemplatesStore()
const { render, applyTemplate } = useNoteTemplates()
const query = ref('')
const applying = ref(false)
const id = useId()

const open = computed({
  get: () => templates.pickerOpen,
  set: (isOpen: boolean) => (isOpen ? templates.openPicker(templates.pickerNoteId) : templates.closePicker()),
})

const matches = computed(() => fuzzyFilter(templates.all, query.value, (template) => template.title))
const { active, onArrow } = useActiveOption(matches, { keyOf: (template) => template.id, resetOn: query })
const selected = computed(() => matches.value[active.value] ?? null)
const preview = computed(() => (selected.value ? render(selected.value) : null))

watch(open, (isOpen) => {
  if (!isOpen) return
  query.value = ''
  active.value = 0
})

/** Up and down arrows move the selection while typing; Enter uses it (not while composing text). */
function onKeydown(event: KeyboardEvent): void {
  if (onArrow(event) || event.key !== 'Enter' || isComposingKey(event)) return
  event.preventDefault()
  void use()
}

async function use(): Promise<void> {
  if (!selected.value || applying.value) return
  applying.value = true
  try {
    const noteId = await applyTemplate(selected.value.id)
    // Ctrl/Cmd+T from the settings: the new note opens on the notes screen.
    if (noteId && router.currentRoute.value.name !== 'home') await router.push({ name: 'home' })
  } finally {
    applying.value = false
  }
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
        :to="{ name: 'settings', hash: '#templates' }"
        @click="templates.closePicker()"
      >
        {{ t('templates.picker.openSettings') }}
      </BaseButton>
    </div>
    <div v-else class="flex flex-col gap-4 md:flex-row" data-testid="template-picker">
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
            :aria-controls="`${id}-list`"
            :aria-activedescendant="selected ? `${id}-option-${active}` : undefined"
            class="min-h-11 w-full min-w-0 rounded-control border-2 border-outline bg-white px-4 text-base text-cocoa outline-none focus:border-coral"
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
            v-for="(template, index) in matches"
            :id="`${id}-option-${index}`"
            :key="template.id"
            role="option"
            :aria-selected="index === active"
            class="flex min-h-11 cursor-pointer items-center gap-2 rounded-control px-3 font-semibold text-cocoa hover:bg-butter aria-selected:bg-butter"
            @click="active = index"
            @dblclick="use"
          >
            <FileText class="size-4 shrink-0 text-cocoa-soft" aria-hidden="true" />
            <span class="truncate">{{ template.title }}</span>
          </li>
        </ul>
      </div>
      <section
        v-if="preview"
        class="flex max-h-96 min-h-48 min-w-0 flex-1 flex-col gap-2 overflow-y-auto rounded-control border-2 border-outline bg-white p-4"
        :aria-label="t('templates.picker.preview')"
        data-testid="template-preview"
      >
        <h3 class="font-display text-xl font-extrabold text-cocoa">{{ preview.title }}</h3>
        <NotePreview :source="preview.body" read-only />
      </section>
    </div>
    <template #actions>
      <BaseButton variant="secondary" @click="templates.closePicker()">{{
        t('templates.picker.cancel')
      }}</BaseButton>
      <BaseButton v-if="templates.all.length > 0" :disabled="!selected" :loading="applying" @click="use">
        {{ t('templates.picker.use') }}
      </BaseButton>
    </template>
  </BaseDialog>
</template>
