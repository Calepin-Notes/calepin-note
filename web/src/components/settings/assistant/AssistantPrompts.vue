<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { promptLimits, type CustomPrompt } from '@/helpers/assistant_prompts'
import { focusMainIfLost } from '@/helpers/skip_link'
import { useAssistantPromptsStore } from '@/stores/assistant_prompts'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BaseTextArea from '@/components/base/BaseTextArea.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import ConfirmDialog from '@/components/base/ConfirmDialog.vue'

/**
 * The user's own prompts for the AI assistant (SPEC §8.7): a name and the
 * instruction sent with the selected passage. They follow the account
 * (issue #134).
 */
const { t } = useI18n()
const prompts = useAssistantPromptsStore()
/** The prompt in the form: a new one has no id yet. */
const draft = ref<{ id?: string; name: string; instruction: string } | null>(null)

function edit({ id, name, instruction }: CustomPrompt): void {
  draft.value = { id, name, instruction }
}

async function save(): Promise<void> {
  if (!draft.value) return
  await prompts.save(draft.value)
  draft.value = null
}

/** The prompt the user is asked about; kept while the dialog closes. */
const removing = ref<CustomPrompt | null>(null)
const confirmingRemoval = ref(false)

function askRemoval(prompt: CustomPrompt): void {
  removing.value = prompt
  confirmingRemoval.value = true
}

async function remove(): Promise<void> {
  const id = removing.value?.id
  if (!id) return
  await prompts.remove(id)
  // Its form goes with it: saving would bring the prompt back.
  if (draft.value?.id === id) draft.value = null
  await nextTick()
  focusMainIfLost()
}
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="assistant-prompts">
    <h3 class="text-title-group text-ink">{{ t('assistant.settings.prompts.title') }}</h3>
    <p class="text-sm text-ink-soft">{{ t('assistant.settings.prompts.description') }}</p>
    <p v-if="prompts.all.length === 0" class="text-sm text-ink-soft">
      {{ t('assistant.settings.prompts.empty') }}
    </p>
    <ul v-else class="flex flex-col gap-2">
      <li
        v-for="prompt in prompts.all"
        :key="prompt.id"
        class="flex items-center gap-2 rounded-control bg-surface p-2"
        data-testid="assistant-prompt-row"
      >
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="truncate font-semibold text-ink">{{ prompt.name }}</span>
          <span class="truncate text-xs text-ink-soft">{{ prompt.instruction }}</span>
        </div>
        <BaseIconButton
          :label="t('assistant.settings.prompts.edit', { name: prompt.name })"
          @click="edit(prompt)"
        >
          <Pencil class="size-4" aria-hidden="true" />
        </BaseIconButton>
        <BaseIconButton
          :label="t('assistant.settings.prompts.remove', { name: prompt.name })"
          @click="askRemoval(prompt)"
        >
          <Trash2 class="size-4" aria-hidden="true" />
        </BaseIconButton>
      </li>
    </ul>
    <form v-if="draft" class="flex flex-col gap-2 rounded-control bg-surface p-2" @submit.prevent="save">
      <BaseTextField
        v-model="draft.name"
        :label="t('assistant.settings.prompts.name')"
        :maxlength="promptLimits.name"
        required
      />
      <BaseTextArea
        v-model="draft.instruction"
        :label="t('assistant.settings.prompts.instruction')"
        :maxlength="promptLimits.instruction"
        required
      />
      <div class="flex flex-wrap justify-end gap-2">
        <BaseButton variant="secondary" @click="draft = null">
          {{ t('assistant.settings.prompts.cancel') }}
        </BaseButton>
        <BaseButton type="submit" :disabled="draft.name.trim() === '' || draft.instruction.trim() === ''">
          {{ t('assistant.settings.prompts.save') }}
        </BaseButton>
      </div>
    </form>
    <BaseButton
      v-else-if="prompts.canAdd"
      variant="secondary"
      class="self-start"
      @click="draft = { name: '', instruction: '' }"
    >
      <Plus class="size-4" aria-hidden="true" />
      {{ t('assistant.settings.prompts.add') }}
    </BaseButton>
    <p v-else class="text-sm text-ink-soft">
      {{ t('assistant.settings.prompts.full', { count: promptLimits.count }) }}
    </p>
    <ConfirmDialog
      v-model:open="confirmingRemoval"
      danger
      :title="t('assistant.settings.prompts.removeTitle')"
      :body="t('assistant.settings.prompts.removeBody', { name: removing?.name ?? '' })"
      :confirm-label="t('notes.confirm.delete')"
      :cancel-label="t('notes.confirm.cancel')"
      @confirm="remove"
    />
  </div>
</template>
