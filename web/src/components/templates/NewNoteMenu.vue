<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ChevronDown } from 'lucide-vue-next'
import { settingsRoute } from '@/helpers/settings_tabs'
import { useNoteTemplates } from '@/composables/useNoteTemplates'
import { useTemplatesStore } from '@/stores/templates'
import BaseMenu, { type MenuItem } from '@/components/base/BaseMenu.vue'

/**
 * Arrow at the end of the "New note" button (SPEC §8.6): a menu to create
 * the note from one of the user's templates, or from the gallery (opens the
 * picker on it) unless the user hid it. With neither, it leads to the
 * templates settings.
 */
const { t } = useI18n()
const router = useRouter()
const templates = useTemplatesStore()
const { applyTemplate } = useNoteTemplates()

const galleryKey = 'gallery'
const settingsKey = 'settings'
const templatePrefix = 'template:'

const items = computed<MenuItem[]>(() => {
  const own = templates.all.map((template) => ({
    key: `${templatePrefix}${template.id}`,
    label: template.title,
  }))
  if (templates.showGallery) return [...own, { key: galleryKey, label: t('templates.newNoteMenu.gallery') }]
  return own.length > 0 ? own : [{ key: settingsKey, label: t('templates.picker.openSettings') }]
})

async function onSelect(key: string): Promise<void> {
  if (key === galleryKey) return templates.openPicker(null, { startsOnGallery: true })
  if (key === settingsKey) {
    await router.push(settingsRoute('notes', 'templates'))
    return
  }
  const result = await applyTemplate(key.slice(templatePrefix.length))
  // Not used (no notebook here, template gone): the picker says why.
  if (result.status !== 'applied' && result.status !== 'cancelled') templates.openPicker()
}
</script>

<template>
  <BaseMenu
    :label="t('templates.newNoteMenu.label')"
    :items="items"
    data-testid="new-note-menu"
    @select="onSelect"
  >
    <template #trigger><ChevronDown class="size-4" aria-hidden="true" /></template>
  </BaseMenu>
</template>
