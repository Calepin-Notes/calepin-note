<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, FolderUp } from 'lucide-vue-next'
import { appleNotesCommand, downloadAppleNotesScript } from '@/import/apple_notes_script'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import CopyableValue from '@/components/settings/agents/CopyableValue.vue'

/**
 * Guide shown on a Mac (SPEC §8.8): download the script that exports the
 * Apple Notes app, run it, then import the folder it creates. The app
 * cannot run the script: a browser reaches neither Notes nor the Terminal.
 */
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ pickFolder: [] }>()
const { t } = useI18n()
const failed = ref(false)

async function download(): Promise<void> {
  failed.value = false
  try {
    await downloadAppleNotesScript()
  } catch {
    failed.value = true
  }
}

function pickFolder(): void {
  open.value = false
  emit('pickFolder')
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('import.appleNotes.title')">
    <p class="text-sm text-ink-soft">{{ t('import.appleNotes.intro') }}</p>
    <ol class="flex flex-col gap-4" data-testid="apple-notes-guide">
      <li class="flex flex-col items-start gap-2">
        <h3 class="text-title-group">{{ t('import.appleNotes.download.title') }}</h3>
        <BaseButton variant="secondary" data-testid="apple-notes-download" @click="download">
          <Download class="size-4" aria-hidden="true" />
          {{ t('import.appleNotes.download.action') }}
        </BaseButton>
        <BaseAlert v-if="failed" tone="error">{{ t('import.appleNotes.download.failed') }}</BaseAlert>
      </li>
      <li class="flex flex-col gap-2">
        <h3 class="text-title-group">{{ t('import.appleNotes.run.title') }}</h3>
        <CopyableValue
          :label="t('import.appleNotes.run.command')"
          :value="appleNotesCommand"
          kind="command"
        />
        <p class="text-sm text-ink-soft">{{ t('import.appleNotes.run.hint') }}</p>
      </li>
      <li class="flex flex-col items-start gap-2">
        <h3 class="text-title-group">{{ t('import.appleNotes.pick.title') }}</h3>
        <p class="text-sm text-ink-soft">{{ t('import.appleNotes.pick.hint') }}</p>
        <BaseButton data-testid="apple-notes-pick" @click="pickFolder">
          <FolderUp class="size-4" aria-hidden="true" />
          {{ t('import.appleNotes.pick.action') }}
        </BaseButton>
      </li>
    </ol>
    <template #actions>
      <BaseButton variant="secondary" @click="open = false">{{ t('import.appleNotes.close') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
