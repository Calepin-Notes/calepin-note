import { computed, ref, shallowRef, watch } from 'vue'
import { defineStore } from 'pinia'
import { locales, tokenErrorCodes, type Locale } from '@calepin/shared'
import { ApiError } from '@/api/errors'
import { tokensApi } from '@/api/tokens'
import { useAccessTokens } from '@/composables/useAccessTokens'
import { needsOnboarding } from '@/helpers/account_update'
import { tokenWasUsed, type TokenRef } from '@/helpers/agent_activity'
import { newId } from '@/helpers/clock'
import { isLastWizardStep, moveWizardStep, toggleInOrder, wizardStepAt } from '@/helpers/onboarding_wizard'
import {
  fillStarterPack,
  galleryPack,
  planStarterContent,
  starterCandidateIds,
  starterTokens,
  type FilledStarterPack,
} from '@/helpers/starter_plan'
import { withTimeout } from '@/helpers/timeout'
import {
  agentPlanningId,
  starterContent,
  starterStructureIds,
  type StarterPackId,
  type StarterStructureId,
} from '@/onboarding/starter_content'
import { catalogThemes, templateCatalog, type CatalogTheme } from '@/templates_catalog/catalog'
import { useAgentsStore } from './agents'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { useSyncStore } from './sync'
import { useTourStore } from './tour'

/**
 * Where the agent step stands: nothing asked yet, the token being created,
 * created (its secret is shown), a token of that name already there (made
 * by an earlier run: its secret cannot be shown again), or a failure.
 */
export type AgentSetupStatus = 'idle' | 'creating' | 'ready' | 'exists' | 'failed'

/** The token the assistant created, with the secret the server answers once. */
export interface AgentSetupToken extends TokenRef {
  secret: string
}

/** How long the end of the assistant waits for the first pull before failing (ms). */
export const initialSyncTimeoutMs = 20_000

/** The names an assistant may have given its token, in any language of the interface. */
const agentTokenNames = locales.map((locale) => starterContent[locale].agentTokenName)

/** What ending the assistant needs from the screen. */
export interface FinishOptions {
  locale: Locale
  tour: boolean
  /** Name of the default notebook, created first on a fresh local database. */
  defaultNotebookName: string
}

/**
 * First-launch assistant (SPEC §8.9): a wizard opened once per account on
 * the first entry into the app after the theme step, and again from the
 * help. Finishing it creates the starter content chosen (SPEC §8.6);
 * finishing or skipping it is recorded on the account. Its choices and the
 * token it created live here, so going back and forth between the steps
 * (or reopening it) keeps them.
 */
export const useOnboardingStore = defineStore('onboarding', () => {
  const auth = useAuthStore()
  const library = useLibraryStore()
  const agents = useAgentsStore()
  const notebooks = useNotebooksStore()
  const sync = useSyncStore()
  const tour = useTourStore()
  const tokens = useAccessTokens()

  const open = ref(false)
  const stepIndex = ref(0)
  const step = computed(() => wizardStepAt(stepIndex.value))
  const isLastStep = computed(() => isLastWizardStep(stepIndex.value))
  /** Closed without an answer (Escape): not opened again by itself before the next load. */
  const dismissed = ref(false)

  const selected = ref<StarterStructureId[]>([])
  /** Gallery themes whose templates are added too, besides the structures. */
  const selectedThemes = ref<CatalogTheme[]>([])
  const projectName = ref('')
  const includesAgentExample = ref(true)
  const applying = ref(false)
  const applyFailed = ref(false)

  const agentStatus = ref<AgentSetupStatus>('idle')
  const agentToken = shallowRef<AgentSetupToken | null>(null)
  /** Name of the token of an earlier run, when `agentStatus` is `exists`. */
  const existingTokenName = ref('')
  const agentConnected = computed(
    () =>
      agentToken.value !== null &&
      tokenWasUsed(library.agentActivity, agentToken.value, agents.signalledAgents)
  )

  /** Opens the assistant by itself when the account has not been through it. */
  function openIfNeeded(): void {
    if (open.value || dismissed.value || !auth.user || !needsOnboarding(auth.user)) return
    stepIndex.value = 0
    open.value = true
  }

  /** Opens the assistant again from the help; the account stays as it is. */
  function relaunch(): void {
    tour.stop()
    stepIndex.value = 0
    applyFailed.value = false
    open.value = true
  }

  function next(): void {
    stepIndex.value = moveWizardStep(stepIndex.value, 1)
  }

  function back(): void {
    stepIndex.value = moveWizardStep(stepIndex.value, -1)
  }

  function toggleStructure(id: StarterStructureId): void {
    selected.value = toggleInOrder(selected.value, id, starterStructureIds)
  }

  function toggleTheme(theme: CatalogTheme): void {
    selectedThemes.value = toggleInOrder(selectedThemes.value, theme, catalogThemes)
  }

  /** Closes without recording anything: the assistant opens again at the next load. */
  function dismiss(): void {
    if (applying.value) return
    open.value = false
    dismissed.value = true
  }

  /** "Skip setup": nothing is created, and the assistant never opens by itself again. */
  function skip(): void {
    if (applying.value) return
    auth.completeOnboarding()
    open.value = false
  }

  /** The packs chosen, in the language asked for, tokens replaced; the gallery themes last. */
  function chosenPacks(locale: Locale): FilledStarterPack[] {
    const content = starterContent[locale]
    const ids: StarterPackId[] = [...selected.value, ...(includesAgentExample.value ? [agentPlanningId] : [])]
    const tokenValues = starterTokens(projectName.value, content.defaultProjectName)
    const catalog = templateCatalog[locale]
    return [
      ...ids.map((id) => fillStarterPack(content.packs[id], tokenValues, catalog)),
      ...(selectedThemes.value.length > 0 ? [galleryPack(catalog, selectedThemes.value)] : []),
    ]
  }

  /**
   * Creates the starter content chosen, in one local transaction (with its
   * outbox entries). What is already there is left alone, so applying
   * twice adds nothing (see `planStarterContent`).
   */
  async function applyStarterContent(locale: Locale): Promise<void> {
    const packs = chosenPacks(locale)
    if (packs.length === 0) return
    const { userId, now } = library.newContext()
    const candidates = starterCandidateIds({ userId, locale, packs })
    await library.transact(async (tx) => {
      // Reads awaited right here (see `queueWrites` on early commits).
      const existingNotebooks = await tx.all('notebooks')
      const existing = {
        notebooks: existingNotebooks,
        tags: await tx.all('tags'),
        templates: await tx.all('templates'),
        notes: await tx.noteSummaries(),
      }
      const deletedIds = new Set([
        ...(await tx.deletedIds('notebooks', candidates.notebooks)),
        ...(await tx.deletedIds('tags', candidates.tags)),
        ...(await tx.deletedIds('templates', candidates.templates)),
        ...(await tx.deletedIds('notes', candidates.notes)),
        ...(await tx.deletedIds('note_tags', candidates.note_tags)),
      ])
      const defaultNotebookId =
        (existingNotebooks.find((item) => item.is_default) ?? existingNotebooks[0])?.id ?? null
      await tx.put(
        planStarterContent({ userId, locale, now, newId, packs, existing, deletedIds, defaultNotebookId })
      )
    })
  }

  /**
   * End of the assistant: creates the starter content in `locale`, records
   * the assistant as done, then starts the tour when asked. A failed write
   * keeps the assistant open, to try again. Resolves to whether it closed.
   *
   * The content waits for the first pull and the default notebook (a second
   * device with an empty local database): the example note needs that
   * notebook, and what the account already holds must be seen to be reused.
   * An account that changed meanwhile (sign-out) gets nothing.
   */
  async function finish(options: FinishOptions): Promise<boolean> {
    if (applying.value) return false
    const userId = library.userId
    applying.value = true
    applyFailed.value = false
    try {
      // A server error keeps the wait open (see `waitForFirstPull`): bounded,
      // so the wizard fails visibly and can retry or be skipped.
      await withTimeout(sync.waitForInitialSync(), initialSyncTimeoutMs)
      if (library.userId !== userId) return false
      await notebooks.ensureDefault(options.defaultNotebookName)
      await applyStarterContent(options.locale)
      if (library.userId !== userId) return false
    } catch {
      applyFailed.value = true
      return false
    } finally {
      applying.value = false
    }
    auth.completeOnboarding()
    open.value = false
    if (options.tour) tour.start()
    return true
  }

  /**
   * Creates the token of the agent step, once: while one is being created
   * or shown, nothing more is asked. A token already on the account from an
   * earlier run of the assistant, in this language or another, is not replaced.
   */
  async function setUpAgent(locale: Locale): Promise<void> {
    if (agentStatus.value === 'creating' || agentStatus.value === 'ready') return
    agentStatus.value = 'creating'
    const name = starterContent[locale].agentTokenName
    const userId = library.userId
    try {
      const earlier = (await tokensApi.list()).find((token) => agentTokenNames.includes(token.name))
      if (library.userId !== userId) {
        agentStatus.value = 'idle'
        return
      }
      if (earlier) return reportExistingToken(earlier.name)
      const created = await tokens.create({ name, ability: 'read_write' })
      // Signed out meanwhile: the secret must not reach the next account. The
      // session is gone, so the token cannot be revoked from here: it stays
      // listed on its account, where its owner can revoke it.
      if (library.userId !== userId) {
        agentStatus.value = 'idle'
        return
      }
      // A signal heard under this name came from an earlier token.
      agents.forgetSignal(created.token.name)
      agentToken.value = { id: created.token.id, name: created.token.name, secret: created.secret }
      agentStatus.value = 'ready'
    } catch (error) {
      if (agentStatus.value !== 'creating') return
      const taken = error instanceof ApiError && error.code === tokenErrorCodes.tokenNameTaken
      if (taken) return reportExistingToken(name)
      agentStatus.value = 'failed'
    }
  }

  function reportExistingToken(name: string): void {
    existingTokenName.value = name
    agentStatus.value = 'exists'
  }

  function reset(): void {
    open.value = false
    dismissed.value = false
    stepIndex.value = 0
    selected.value = []
    selectedThemes.value = []
    projectName.value = ''
    includesAgentExample.value = true
    applyFailed.value = false
    agentStatus.value = 'idle'
    agentToken.value = null
    existingTokenName.value = ''
  }

  // Sign-out or another account: choices and the token's secret go with it.
  watch(() => library.userId, reset)

  return {
    open,
    stepIndex,
    step,
    isLastStep,
    selected,
    selectedThemes,
    projectName,
    includesAgentExample,
    applying,
    applyFailed,
    agentStatus,
    agentToken,
    existingTokenName,
    agentConnected,
    openIfNeeded,
    relaunch,
    next,
    back,
    toggleStructure,
    toggleTheme,
    dismiss,
    skip,
    finish,
    applyStarterContent,
    setUpAgent,
  }
})
