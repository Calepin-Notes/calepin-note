<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAnchorScroll } from '@/composables/useAnchorScroll'
import { useTemplatePickerKeys } from '@/composables/useTemplatePickerKeys'
import { FileText, Plus } from 'lucide-vue-next'
import type { Template } from '@calepin/shared'
import { useTemplatesStore } from '@/stores/templates'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseMenu, { type MenuItem } from '@/components/base/BaseMenu.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import BaseSection from '@/components/base/BaseSection.vue'
import TemplateEditorDialog from './TemplateEditorDialog.vue'
import TemplateGallery from './TemplateGallery.vue'
import TemplateSyntaxHelp from './TemplateSyntaxHelp.vue'

/**
 * « Modèles » settings (SPEC §8.6): the user's templates, created, edited,
 * renamed and deleted here, the template gallery to copy from, and a
 * reference of the template syntax.
 */
const { t } = useI18n()
const templates = useTemplatesStore()
const pickerKeys = useTemplatePickerKeys()
const description = computed(() =>
  pickerKeys.value
    ? t('templates.settings.description', { keys: pickerKeys.value })
    : t('templates.settings.descriptionNoKeys')
)
const editorOpen = ref(false)
const editing = ref<Template | null>(null)
const deleting = ref<Template | null>(null)
const confirmOpen = ref(false)
const root = ref<HTMLElement | null>(null)

/** Opened from a link naming the section: brought into view. */
useAnchorScroll('templates', root)

const menuItems = computed<MenuItem[]>(() => [
  { key: 'edit', label: t('templates.settings.edit') },
  { key: 'delete', label: t('templates.settings.delete'), danger: true },
])

function openEditor(template: Template | null): void {
  editing.value = template
  editorOpen.value = true
}

function onSelect(template: Template, key: string): void {
  if (key === 'edit') openEditor(template)
  if (key !== 'delete') return
  deleting.value = template
  confirmOpen.value = true
}

async function save(fields: { title: string; body: string }): Promise<void> {
  if (editing.value) await templates.update(editing.value.id, fields)
  else await templates.create(fields.title, fields.body)
}

async function confirmDelete(): Promise<void> {
  const template = deleting.value
  if (template) await templates.remove(template.id)
}
</script>

<template>
  <div id="templates" ref="root" class="scroll-mt-4">
    <BaseSection :title="t('templates.settings.title')" :description="description">
      <div class="flex flex-col gap-3" data-testid="templates-settings">
        <p v-if="templates.all.length === 0" class="text-sm text-ink-soft">
          {{ t('templates.settings.empty') }}
        </p>
        <ul v-else class="flex flex-col divide-y-2 divide-line" :aria-label="t('templates.picker.list')">
          <li
            v-for="template in templates.all"
            :key="template.id"
            class="flex items-center justify-between gap-3 py-1"
            data-testid="template-row"
          >
            <button
              type="button"
              class="flex min-h-7 pointer-coarse:min-h-11 min-w-0 flex-1 items-center gap-2 rounded-control px-2 text-left font-semibold text-ink hover:bg-hover"
              @click="openEditor(template)"
            >
              <FileText class="size-4 shrink-0 text-ink-soft" aria-hidden="true" />
              <span class="truncate">{{ template.title }}</span>
            </button>
            <BaseMenu
              :label="t('templates.settings.actionsFor', { title: template.title })"
              :items="menuItems"
              @select="onSelect(template, $event)"
            />
          </li>
        </ul>
        <div>
          <BaseButton variant="secondary" @click="openEditor(null)">
            <Plus class="size-4" aria-hidden="true" />
            {{ t('templates.settings.add') }}
          </BaseButton>
        </div>
        <TemplateGallery />
        <TemplateSyntaxHelp />
      </div>
      <TemplateEditorDialog v-model:open="editorOpen" :template="editing" @save="save" />
      <ConfirmDialog
        v-model:open="confirmOpen"
        danger
        :title="t('templates.settings.confirmDeleteTitle')"
        :body="t('templates.settings.confirmDeleteBody', { title: deleting?.title ?? '' })"
        :confirm-label="t('templates.settings.confirmDelete')"
        :cancel-label="t('templates.settings.cancel')"
        @confirm="confirmDelete"
      />
    </BaseSection>
  </div>
</template>
