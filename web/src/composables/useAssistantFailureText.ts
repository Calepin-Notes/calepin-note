import { useI18n } from 'vue-i18n'
import { isNativeApp } from '@/api/server_url'
import { assistantErrorKey, type AssistantFailure } from '@/helpers/assistant_errors'

/** The message of a failure of the AI provider, followed by what the provider itself said. */
export function useAssistantFailureText(): (failure: AssistantFailure) => string {
  const { t } = useI18n()
  return ({ code, detail }) => {
    const message = t(`assistant.errors.${assistantErrorKey(code, isNativeApp())}`)
    return detail ? t('assistant.errors.detail', { message, detail }) : message
  }
}
