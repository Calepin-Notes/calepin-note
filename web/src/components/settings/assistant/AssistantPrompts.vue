<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import { promptLimits, type CustomPrompt } from '@/helpers/assistant_prompts'
import { useAssistantStore } from '@/stores/assistant'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'
import BaseTextArea from '@/components/base/BaseTextArea.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'

/**
 * The user's own prompts for the AI assistant (SPEC §8.7): a name and the
 * instruction sent with the selected passage. Kept on this device.
 */
const { t } = useI18n()
const assistant = useAssistantStore()
/** The prompt in the form: a new one has no id yet. */
const draft = ref<{ id?: string; name: string; instruction: string } | null>(null)

function edit(prompt: CustomPrompt): void {
  draft.value = { ...prompt }
}

function save(): void {
  if (!draft.value) return
  assistant.savePrompt(draft.value)
  draft.value = null
}
</script>

<template>
  <div class="flex flex-col gap-2" data-testid="assistant-prompts">
    <h3 class="text-sm font-semibold text-cocoa">{{ t('assistant.settings.prompts.title') }}</h3>
    <p class="text-sm text-cocoa-soft">{{ t('assistant.settings.prompts.description') }}</p>
    <p v-if="assistant.prompts.length === 0" class="text-sm text-cocoa-soft">
      {{ t('assistant.settings.prompts.empty') }}
    </p>
    <ul v-else class="flex flex-col gap-2">
      <li
        v-for="prompt in assistant.prompts"
        :key="prompt.id"
        class="flex items-center gap-2 rounded-control bg-white p-2"
        data-testid="assistant-prompt-row"
      >
        <div class="flex min-w-0 flex-1 flex-col">
          <span class="truncate font-semibold text-cocoa">{{ prompt.name }}</span>
          <span class="truncate text-xs text-cocoa-soft">{{ prompt.instruction }}</span>
        </div>
        <BaseIconButton
          :label="t('assistant.settings.prompts.edit', { name: prompt.name })"
          @click="edit(prompt)"
        >
          <Pencil class="size-4" aria-hidden="true" />
        </BaseIconButton>
        <BaseIconButton
          :label="t('assistant.settings.prompts.remove', { name: prompt.name })"
          @click="assistant.removePrompt(prompt.id)"
        >
          <Trash2 class="size-4" aria-hidden="true" />
        </BaseIconButton>
      </li>
    </ul>
    <form v-if="draft" class="flex flex-col gap-2 rounded-control bg-white p-2" @submit.prevent="save">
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
      v-else-if="assistant.canAddPrompt"
      variant="secondary"
      class="self-start"
      @click="draft = { name: '', instruction: '' }"
    >
      <Plus class="size-4" aria-hidden="true" />
      {{ t('assistant.settings.prompts.add') }}
    </BaseButton>
    <p v-else class="text-sm text-cocoa-soft">
      {{ t('assistant.settings.prompts.full', { count: promptLimits.count }) }}
    </p>
  </div>
</template>
