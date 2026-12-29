<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { ChevronDown, LayoutTemplate } from 'lucide-vue-next'
import { settingsRoute } from '@/helpers/settings_tabs'
import { useScreen } from '@/composables/useScreen'
import { applyTemplateErrorKeys, useNoteTemplates } from '@/composables/useNoteTemplates'
import { useTemplatesStore } from '@/stores/templates'
import BaseMenu, { type MenuItem } from '@/components/base/BaseMenu.vue'

/**
 * Arrow at the end of the "New note" button (SPEC §8.6): a menu to create
 * the note from one of the user's templates, or from the gallery (opens the
 * picker on it) unless the user hid it. Past a few templates, "More
 * templates…" opens the picker. With neither templates nor gallery, it
 * leads to the templates settings. On a phone it stands alone (the "New
 * note" button floats): a templates icon replaces the arrow.
 */
const { t } = useI18n()
const router = useRouter()
const templates = useTemplatesStore()
const { isPhone } = useScreen()
const { applyTemplate } = useNoteTemplates()

const galleryKey = 'gallery'
const moreKey = 'more'
const settingsKey = 'settings'
const templatePrefix = 'template:'
/** Templates listed in the menu; the others are one click away, in the picker. */
const listedTemplates = 8

const items = computed<MenuItem[]>(() => {
  const own = templates.all
    .slice(0, listedTemplates)
    .map((template) => ({ key: `${templatePrefix}${template.id}`, label: template.title }))
  const more =
    templates.all.length > listedTemplates ? [{ key: moreKey, label: t('templates.newNoteMenu.more') }] : []
  if (templates.showGallery) {
    return [...own, ...more, { key: galleryKey, label: t('templates.newNoteMenu.gallery') }]
  }
  return own.length > 0
    ? [...own, ...more]
    : [{ key: settingsKey, label: t('templates.picker.openSettings') }]
})

async function onSelect(key: string): Promise<void> {
  if (key === galleryKey) return templates.openPicker(null, { startsOnGallery: true })
  if (key === moreKey) return templates.openPicker()
  if (key === settingsKey) {
    await router.push(settingsRoute('notes', 'templates'))
    return
  }
  await createFromTemplate(key.slice(templatePrefix.length))
}

/** Creates the note from a template; when it cannot, the picker opens and says why. */
async function createFromTemplate(templateId: string): Promise<void> {
  let errorKey: string | null
  try {
    const result = await applyTemplate(templateId)
    errorKey = result.status === 'applied' ? null : applyTemplateErrorKeys[result.status]
  } catch {
    // A local database error: nothing was written, the user may try again.
    errorKey = 'templates.picker.errors.failed'
  }
  if (errorKey) templates.openPicker(null, { errorKey })
}
</script>

<template>
  <BaseMenu
    :label="t('templates.newNoteMenu.label')"
    :items="items"
    :variant="isPhone ? 'icon' : 'split'"
    data-testid="new-note-menu"
    @select="onSelect"
  >
    <template #trigger
      ><component :is="isPhone ? LayoutTemplate : ChevronDown" class="size-4" aria-hidden="true"
    /></template>
  </BaseMenu>
</template>
