<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  maxTokenNameLength,
  mcpConnectSnippets,
  mcpConnectTargets,
  type CreateAccessTokenInput,
  type CreatedAccessTokenResponse,
  type McpConnectTarget,
  type TokenAbility,
} from '@calepin/shared'
import { serverOrigin } from '@/api/server_url'
import { useFieldErrors } from '@/composables/useFieldErrors'
import { useFormSubmit } from '@/composables/useFormSubmit'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseDialog from '@/components/base/BaseDialog.vue'
import BaseRadioGroup from '@/components/base/BaseRadioGroup.vue'
import BaseSelect from '@/components/base/BaseSelect.vue'
import BaseTextField from '@/components/base/BaseTextField.vue'
import CopyableValue from './CopyableValue.vue'

interface Props {
  create: (input: CreateAccessTokenInput) => Promise<CreatedAccessTokenResponse>
}

/**
 * Creates an MCP token, then shows once its secret and what to copy to
 * connect an agent (Claude Code command or JSON configuration): closing the
 * dialog forgets them.
 */
const props = defineProps<Props>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { pending, errorKey, fieldErrors, submit } = useFormSubmit()
const fieldError = useFieldErrors(fieldErrors)

const name = ref('')
const ability = ref<TokenAbility>('read_write')
const secret = ref<string | null>(null)
const target = ref<McpConnectTarget>('claude_code')

const abilityOptions = computed(() => [
  { value: 'read_write', label: t('settings.agents.abilities.read_write') },
  { value: 'read', label: t('settings.agents.abilities.read') },
])
const targetOptions = computed(() =>
  mcpConnectTargets.map((value) => ({ value, label: t(`settings.agents.targets.${value}`) }))
)
const snippet = computed(() =>
  secret.value ? mcpConnectSnippets({ origin: serverOrigin(), secret: secret.value })[target.value] : ''
)

watch(open, (isOpen) => {
  if (isOpen) return
  name.value = ''
  ability.value = 'read_write'
  secret.value = null
  target.value = 'claude_code'
  errorKey.value = null
  fieldErrors.value = {}
})

async function save() {
  await submit(async () => {
    const created = await props.create({ name: name.value.trim(), ability: ability.value })
    secret.value = created.secret
  })
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('settings.agents.createTitle')">
    <template v-if="secret === null">
      <BaseAlert v-if="errorKey" tone="error">{{ t(errorKey) }}</BaseAlert>
      <BaseTextField
        v-model="name"
        :label="t('settings.agents.name')"
        :hint="t('settings.agents.nameHint')"
        :error="fieldError('name')"
        :maxlength="maxTokenNameLength"
        required
      />
      <BaseSelect
        :model-value="ability"
        :label="t('settings.agents.ability')"
        :options="abilityOptions"
        @update:model-value="ability = $event as TokenAbility"
      />
    </template>
    <div v-else class="flex flex-col gap-4" data-testid="token-created">
      <BaseAlert>{{ t('settings.agents.shownOnce') }}</BaseAlert>
      <CopyableValue :label="t('settings.agents.secret')" :value="secret" kind="secret" />
      <BaseRadioGroup
        v-model="target"
        :legend="t('settings.agents.connectWith')"
        :options="targetOptions"
        data-testid="connect-target"
      />
      <CopyableValue :label="t(`settings.agents.snippets.${target}`)" :value="snippet" kind="command" />
      <p class="text-xs text-cocoa-soft" data-testid="connect-hint">
        {{ t(`settings.agents.snippetHints.${target}`) }}
      </p>
    </div>
    <template #actions>
      <template v-if="secret === null">
        <BaseButton variant="secondary" @click="open = false">{{ t('notes.confirm.cancel') }}</BaseButton>
        <BaseButton type="submit" :loading="pending" :disabled="!name.trim()" @click="save">{{
          t('settings.agents.create')
        }}</BaseButton>
      </template>
      <BaseButton v-else @click="open = false">{{ t('settings.agents.done') }}</BaseButton>
    </template>
  </BaseDialog>
</template>
