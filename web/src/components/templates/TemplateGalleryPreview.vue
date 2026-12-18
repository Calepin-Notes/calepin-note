<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { CatalogTemplate } from '@/templates_catalog/catalog'
import { useNoteTemplates } from '@/composables/useNoteTemplates'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import { LazyNotePreview } from '@/components/lazy'

interface Props {
  /** Entry shown; the dialog stays closed without one. */
  entry: CatalogTemplate | null
}

const props = defineProps<Props>()
const emit = defineEmits<{ add: [entry: CatalogTemplate] }>()
const open = defineModel<boolean>('open', { required: true })

/**
 * Preview of a gallery entry (SPEC §8.6): the note it would create right
 * now (title, then the rendered body), with "Add to my templates".
 */
const { t } = useI18n()
const { render } = useNoteTemplates()
const rendered = computed(() => (props.entry ? render(props.entry) : null))

function add(): void {
  if (props.entry) emit('add', props.entry)
  open.value = false
}
</script>

<template>
  <BaseDialog
    v-model:open="open"
    :title="t('templates.gallery.previewOf', { title: props.entry?.title ?? '' })"
    size="medium"
  >
    <section
      v-if="rendered"
      class="flex max-h-[60vh] min-h-48 flex-col gap-2 overflow-y-auto rounded-control border border-outline bg-white p-3"
      :aria-label="t('templates.gallery.preview')"
      data-testid="gallery-preview"
    >
      <h3 class="font-display text-base font-semibold text-cocoa">{{ rendered.title }}</h3>
      <LazyNotePreview :source="rendered.body" read-only />
    </section>
    <template #actions>
      <BaseButton variant="secondary" @click="open = false">{{ t('templates.gallery.close') }}</BaseButton>
      <BaseButton :disabled="!props.entry" @click="add">{{ t('templates.gallery.add') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
