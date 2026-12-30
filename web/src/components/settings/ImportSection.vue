<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { FolderUp, ImagePlus, NotebookPen, Upload } from 'lucide-vue-next'
import { importAccept, supportsFolderPicker } from '@/helpers/import_files'
import { isMacComputer } from '@/helpers/key_display'
import { notebookPathLabels } from '@/helpers/notebook_tree'
import { useImport } from '@/composables/useImport'
import { useImportDrop } from '@/composables/useImportDrop'
import { useScreen } from '@/composables/useScreen'
import { useImportsStore } from '@/stores/imports'
import { useNotebooksStore } from '@/stores/notebooks'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import AppleNotesGuide from '@/components/import/AppleNotesGuide.vue'
import ImportReport from '@/components/import/ImportReport.vue'
import BaseSection from '@/components/base/BaseSection.vue'

/**
 * « Import » (SPEC §8.8): Markdown and HTML files, a folder whose
 * sub-folders become nested notebooks, or a ZIP archive, read on the device.
 */
const { t } = useI18n()
const imports = useImportsStore()
const notebooks = useNotebooksStore()
const { importFiles, reattachImages } = useImport()

/** Chosen notebook id; empty for the top level. */
const target = ref('')
const filesInput = ref<HTMLInputElement | null>(null)
const folderInput = ref<HTMLInputElement | null>(null)
const reattachInput = ref<HTMLInputElement | null>(null)
const canPickFolder = supportsFolderPicker()
/** The Apple Notes guide needs a Mac: its script runs with `osascript`. */
const onMac = isMacComputer(navigator)
const guideOpen = ref(false)

const targets = computed(() => {
  const labels = notebookPathLabels(notebooks.all)
  const options = notebooks.all
    .map((notebook) => ({ value: notebook.id, label: labels.get(notebook.id) ?? notebook.name }))
    .toSorted((a, b) => a.label.localeCompare(b.label))
  return [{ value: '', label: t('import.target.root') }, ...options]
})

/** The picked files; the input is cleared so the same pick can be made again. */
function takeFiles(event: Event): File[] {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  input.value = ''
  return files
}

async function onPick(event: Event): Promise<void> {
  const files = takeFiles(event)
  if (files.length > 0) await importFiles(files, target.value || null)
}

/** Files and folders dropped on the buttons that choose them. */
const { coarsePointer } = useScreen()
const { over, onDragOver, onDragLeave, onDrop } = useImportDrop({
  busy: () => imports.busy,
  take: (items) => void importFiles(items, target.value || null),
})

/** The same files picked again: their images go to the notes already imported. */
async function onPickAgain(event: Event): Promise<void> {
  const files = takeFiles(event)
  if (files.length > 0) await reattachImages(files, target.value || null)
}

/** Last step of the Apple Notes guide: the exported folder, or its files where folders cannot be picked. */
function pickExportedFolder(): void {
  const input = folderInput.value ?? filesInput.value
  input?.click()
}
</script>

<template>
  <BaseSection :title="t('import.title')" :description="t('import.description')">
    <div class="flex flex-col items-start gap-3" data-testid="import-section">
      <BaseSelect
        v-model="target"
        :label="t('import.target.label')"
        :options="targets"
        :disabled="imports.busy"
      />
      <!-- The buttons do the same from the keyboard; a finger drags no file here. -->
      <div
        class="flex w-full flex-col items-start gap-3 rounded-card border border-dashed p-4"
        :class="over ? 'border-ink bg-hover' : 'border-control'"
        data-testid="import-drop-zone"
        @dragenter="onDragOver"
        @dragover="onDragOver"
        @dragleave="onDragLeave"
        @drop="onDrop"
      >
        <div class="flex flex-wrap gap-2">
          <BaseButton :loading="imports.busy" data-testid="import-files" @click="filesInput?.click()">
            <Upload class="size-4" aria-hidden="true" />
            {{ imports.busy ? t('import.busy') : t('import.files') }}
          </BaseButton>
          <BaseButton
            v-if="canPickFolder"
            variant="secondary"
            :disabled="imports.busy"
            data-testid="import-folder"
            @click="folderInput?.click()"
          >
            <FolderUp class="size-4" aria-hidden="true" />
            {{ t('import.folder') }}
          </BaseButton>
          <BaseButton
            v-if="onMac"
            variant="secondary"
            :disabled="imports.busy"
            data-testid="import-apple-notes"
            @click="guideOpen = true"
          >
            <NotebookPen class="size-4" aria-hidden="true" />
            {{ t('import.appleNotes.open') }}
          </BaseButton>
        </div>
        <p v-if="!coarsePointer" class="max-w-prose text-sm text-ink-soft">
          {{ over ? t('import.drop.over') : t('import.drop.hint') }}
        </p>
      </div>
      <AppleNotesGuide v-if="onMac" v-model:open="guideOpen" @pick-folder="pickExportedFolder" />
      <input
        ref="filesInput"
        type="file"
        multiple
        hidden
        :accept="importAccept"
        data-testid="import-files-input"
        @change="onPick"
      />
      <input
        v-if="canPickFolder"
        ref="folderInput"
        type="file"
        webkitdirectory
        hidden
        data-testid="import-folder-input"
        @change="onPick"
      />
      <p class="max-w-prose text-sm text-ink-soft">{{ t('import.formats') }} {{ t('import.imagesNote') }}</p>
      <div class="flex flex-col items-start gap-2">
        <p class="max-w-prose text-sm text-ink-soft">{{ t('import.reattach.hint') }}</p>
        <BaseButton
          variant="secondary"
          :disabled="imports.busy"
          data-testid="import-reattach"
          @click="reattachInput?.click()"
        >
          <ImagePlus class="size-4" aria-hidden="true" />
          {{ t('import.reattach.action') }}
        </BaseButton>
        <!-- A folder where the browser can pick one, else files (an archive on a phone). -->
        <input
          ref="reattachInput"
          type="file"
          hidden
          multiple
          :webkitdirectory="canPickFolder || undefined"
          :accept="canPickFolder ? undefined : importAccept"
          data-testid="import-reattach-input"
          @change="onPickAgain"
        />
      </div>
      <p
        role="status"
        aria-live="polite"
        class="font-mono text-sm text-ink-soft"
        data-testid="import-progress"
      >
        <template v-if="imports.progress && imports.progress.images > 0">
          {{
            t(
              'import.progressImages',
              { done: imports.progress.done, total: imports.progress.total, n: imports.progress.images },
              imports.progress.images
            )
          }}
        </template>
        <template v-else-if="imports.progress">
          {{ t('import.progress', { done: imports.progress.done, total: imports.progress.total }) }}
        </template>
      </p>
      <ImportReport />
    </div>
  </BaseSection>
</template>
