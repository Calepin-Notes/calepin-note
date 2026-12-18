<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { FileText, Plus } from 'lucide-vue-next'
import type { Template } from '@calepin/shared'
import { useTemplatesStore } from '@/stores/templates'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseMenu, { type MenuItem } from '@/components/base/BaseMenu.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'
import SettingsSection from '@/components/settings/SettingsSection.vue'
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
const editorOpen = ref(false)
const editing = ref<Template | null>(null)
const deleting = ref<Template | null>(null)
const confirmOpen = ref(false)
const route = useRoute()
const root = ref<HTMLElement | null>(null)

/** Opened from the sidebar or the template picker: brought into view. */
onMounted(() => {
  if (route?.hash === '#templates') root.value?.scrollIntoView?.({ block: 'start' })
})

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
    <SettingsSection
      :title="t('templates.settings.title')"
      :description="t('templates.settings.description')"
    >
      <div class="flex flex-col gap-3" data-testid="templates-settings">
        <p v-if="templates.all.length === 0" class="text-sm text-cocoa-soft">
          {{ t('templates.settings.empty') }}
        </p>
        <ul v-else class="flex flex-col divide-y-2 divide-outline" :aria-label="t('templates.picker.list')">
          <li
            v-for="template in templates.all"
            :key="template.id"
            class="flex items-center justify-between gap-3 py-1"
            data-testid="template-row"
          >
            <button
              type="button"
              class="flex min-h-7 pointer-coarse:min-h-11 min-w-0 flex-1 items-center gap-2 rounded-control px-2 text-left font-semibold text-cocoa hover:bg-butter"
              @click="openEditor(template)"
            >
              <FileText class="size-4 shrink-0 text-cocoa-soft" aria-hidden="true" />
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
        :title="t('templates.settings.confirmDeleteTitle')"
        :body="t('templates.settings.confirmDeleteBody', { title: deleting?.title ?? '' })"
        :confirm-label="t('templates.settings.confirmDelete')"
        :cancel-label="t('templates.settings.cancel')"
        @confirm="confirmDelete"
      />
    </SettingsSection>
  </div>
</template>
