<script setup lang="ts">
import { computed, ref, toRef, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { Check, Eye, Plus } from 'lucide-vue-next'
import { defaultLocale, isLocale } from '@calepin/shared'
import { templateCatalog, type CatalogTemplate, type CatalogTheme } from '@/templates_catalog/catalog'
import { filterGallery, galleryThemes } from '@/helpers/template_gallery'
import { useTemplatesStore } from '@/stores/templates'
import { useAnchorScroll } from '@/composables/useAnchorScroll'
import { useTemplatePickerKeys } from '@/composables/useTemplatePickerKeys'
import BaseBadge from '@/components/base/BaseBadge.vue'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSearchField from '@/components/base/BaseSearchField.vue'
import BaseToggle from '@/components/base/BaseToggle.vue'
import TemplateGalleryPreview from './TemplateGalleryPreview.vue'

/**
 * Template gallery (SPEC §8.6): the built-in catalogue in the interface
 * language, by theme, with a search, a preview and "Add to my templates"
 * (a copy keeping the entry's key). Entries the user has a copy of are
 * marked "Added"; adding them again stays possible.
 */
const { t, locale } = useI18n()
const templates = useTemplatesStore()
const pickerKeys = useTemplatePickerKeys()
const pickerHint = computed(() =>
  pickerKeys.value
    ? t('templates.gallery.showInPickerHint', { keys: pickerKeys.value })
    : t('templates.gallery.showInPickerHintNoKeys')
)
const query = ref('')
const theme = ref<CatalogTheme | null>(null)
const previewed = ref<CatalogTemplate | null>(null)
const previewOpen = ref(false)
const notice = ref('')
/** Why the last copy failed (a local database error); `null` once it worked. */
const errorKey = ref<string | null>(null)
const uid = useId()
const root = ref<HTMLElement | null>(null)

/** Opened by the palette command (`#template-gallery`): brought into view, again on each request. */
useAnchorScroll('template-gallery', root, { again: toRef(templates, 'galleryRequest') })

const entries = computed(() => templateCatalog[isLocale(locale.value) ? locale.value : defaultLocale])
const themes = computed(() => galleryThemes(entries.value))
const themeLabel = (key: CatalogTheme) => t(`templates.gallery.themes.${key}`)
const groups = computed(() =>
  filterGallery(entries.value, { query: query.value, theme: theme.value, themeLabel })
)
const filters = computed(() => [
  { key: null, label: t('templates.gallery.allThemes') },
  ...themes.value.map((key) => ({ key, label: themeLabel(key) })),
])

function preview(entry: CatalogTemplate): void {
  previewed.value = entry
  previewOpen.value = true
}

async function add(entry: CatalogTemplate): Promise<void> {
  errorKey.value = null
  // Cleared first: a status region whose text does not change is not read
  // again when the same entry is added twice in a row.
  notice.value = ''
  try {
    await templates.addFromCatalog(entry)
    notice.value = t('templates.gallery.addedNotice', { title: entry.title })
  } catch {
    errorKey.value = 'templates.gallery.addFailed'
  }
}
</script>

<template>
  <section
    id="template-gallery"
    ref="root"
    class="flex scroll-mt-4 flex-col gap-3"
    :aria-labelledby="`${uid}-title`"
    data-testid="template-gallery"
  >
    <div class="flex flex-col gap-1">
      <h3 :id="`${uid}-title`" class="text-title-section text-ink">
        {{ t('templates.gallery.title') }}
      </h3>
      <p class="text-sm text-ink-soft">{{ t('templates.gallery.description') }}</p>
    </div>
    <BaseToggle
      v-model="templates.showGallery"
      :label="t('templates.gallery.showInPicker')"
      :hint="pickerHint"
      data-testid="gallery-show-in-picker"
    />
    <BaseSearchField v-model="query" :label="t('templates.gallery.search')" label-shown />
    <div role="group" :aria-label="t('templates.gallery.themeFilter')" class="flex flex-wrap gap-1.5">
      <button
        v-for="filter in filters"
        :key="filter.key ?? 'all'"
        type="button"
        :aria-pressed="theme === filter.key"
        class="min-h-7 pointer-coarse:min-h-11 rounded-pill border border-control px-3 text-sm font-semibold text-ink hover:bg-hover aria-pressed:border-ink aria-pressed:bg-selected"
        @click="theme = filter.key"
      >
        {{ filter.label }}
      </button>
    </div>
    <p v-if="groups.length === 0" class="text-sm text-ink-soft" data-testid="gallery-no-match">
      {{ t('templates.gallery.noMatch') }}
    </p>
    <section
      v-for="group in groups"
      :key="group.theme"
      class="flex flex-col gap-2"
      :aria-labelledby="`${uid}-theme-${group.theme}`"
    >
      <h4 :id="`${uid}-theme-${group.theme}`" class="text-title-group text-ink-soft">
        {{ themeLabel(group.theme) }}
      </h4>
      <ul class="grid gap-2 sm:grid-cols-2">
        <li
          v-for="entry in group.entries"
          :key="entry.key"
          class="flex flex-col gap-2 rounded-control border border-line bg-surface p-3"
          data-testid="gallery-entry"
        >
          <div class="flex items-start justify-between gap-2">
            <span :id="`${uid}-entry-${entry.key}`" class="font-semibold text-ink">{{ entry.title }}</span>
            <BaseBadge
              v-if="templates.catalogKeys.has(entry.key)"
              tone="success"
              :icon="Check"
              class="shrink-0"
              data-testid="gallery-added"
            >
              {{ t('templates.gallery.added') }}
            </BaseBadge>
          </div>
          <p class="text-sm text-ink-soft">{{ entry.description }}</p>
          <div class="mt-auto flex flex-wrap gap-2">
            <BaseButton
              variant="secondary"
              :aria-describedby="`${uid}-entry-${entry.key}`"
              @click="preview(entry)"
            >
              <Eye class="size-4" aria-hidden="true" />
              {{ t('templates.gallery.preview') }}
            </BaseButton>
            <BaseButton
              variant="secondary"
              :aria-describedby="`${uid}-entry-${entry.key}`"
              @click="add(entry)"
            >
              <Plus class="size-4" aria-hidden="true" />
              {{ t('templates.gallery.add') }}
            </BaseButton>
          </div>
        </li>
      </ul>
    </section>
    <BaseAlert v-if="errorKey" tone="error" data-testid="gallery-error">{{ t(errorKey) }}</BaseAlert>
    <p class="sr-only" role="status" data-testid="gallery-notice">{{ notice }}</p>
    <TemplateGalleryPreview v-model:open="previewOpen" :entry="previewed" @add="add" />
  </section>
</template>
