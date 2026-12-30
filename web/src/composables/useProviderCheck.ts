import { computed, onScopeDispose, ref, watch } from 'vue'
import { listModels, testKey } from '@/api/assistant_models'
import type { ProviderAccess } from '@/api/assistant_provider'
import { AssistantError, failureOf, type AssistantFailure } from '@/helpers/assistant_errors'
import { assistantKey, providerBaseUrl, providerCallable } from '@/helpers/assistant_settings'
import { useAssistantStore } from '@/stores/assistant'

/** What the user asked of the provider: its models, or whether it takes the key. */
export type ProviderQuestion = 'models' | 'key'

/** A provider silent for this long is out of reach. */
const timeoutMs = 20_000

/**
 * Asks the configured provider for its models and tests the key, from the
 * settings (SPEC §8.7). Asked only on a click; an answer is about the
 * provider, the address and the key it was asked with: changing any of them
 * drops it, along with a call still running.
 */
export function useProviderCheck() {
  const store = useAssistantStore()
  const running = ref<ProviderQuestion | null>(null)
  const answered = ref<ProviderQuestion | null>(null)
  const models = ref<string[] | null>(null)
  const failure = ref<AssistantFailure | null>(null)
  let current: AbortController | null = null

  const key = computed(() => assistantKey(store.settings, store.keys))
  const canAsk = computed(
    () => store.unconfirmedAddress === null && providerCallable(store.settings, store.keys)
  )

  function forget(): void {
    current?.abort()
    current = null
    running.value = null
    answered.value = null
    failure.value = null
  }

  async function call(question: ProviderQuestion, signal: AbortSignal): Promise<string[] | null> {
    const access: ProviderAccess = { settings: store.settingsForCall(), keys: store.keys, signal }
    if (question === 'models') return listModels(access)
    await testKey(access)
    return null
  }

  async function ask(question: ProviderQuestion): Promise<void> {
    forget()
    const controller = new AbortController()
    current = controller
    running.value = question
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const found = await call(question, controller.signal)
      if (current !== controller) return
      if (found) models.value = found
      answered.value = question
    } catch (error) {
      if (current !== controller) return
      // Still the current call, yet aborted: the time ran out.
      failure.value = failureOf(controller.signal.aborted ? new AssistantError('network') : error)
    } finally {
      clearTimeout(timer)
      if (current === controller) running.value = null
    }
  }

  watch([() => store.settings.provider, () => providerBaseUrl(store.settings), key, canAsk], () => {
    forget()
    models.value = null
  })
  onScopeDispose(forget)

  return { key, canAsk, running, answered, models, failure, ask }
}
