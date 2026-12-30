import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, test, vi, type MockInstance } from 'vitest'
import type { AgentActivity, AuthUser } from '@calepin/shared'
import { accountApi } from '@/api/account'
import { authApi } from '@/api/auth'
import { ApiError } from '@/api/errors'
import { connectRealtime } from '@/api/realtime'
import { tokensApi } from '@/api/tokens'
import { useLocalDatabase } from '@/db/session'
import { TEST_USER_ID } from '@/db/test_database'
import { eventually, startTestLibrary } from '@/test/library'
import { useAgentsStore } from './agents'
import { useAuthStore } from './auth'
import { useLibraryStore } from './library'
import { useNotebooksStore } from './notebooks'
import { initialSyncTimeoutMs, useOnboardingStore } from './onboarding'
import { useSyncStore } from './sync'
import { useTourStore } from './tour'

vi.mock('@/api/realtime', () => ({ connectRealtime: vi.fn(() => ({ close: vi.fn() })) }))

const user: AuthUser = {
  id: TEST_USER_ID,
  email: 'alice@example.test',
  emailVerified: true,
  verificationExempt: false,
  locale: 'en',
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  theme: 'calepin',
  themeStepSeen: true,
  onboardingCompleted: false,
  lastSeenVersion: null,
  twoFactorEnabled: false,
  mcpEnabled: true,
  plan: 'free',
  createdAt: '2026-12-11T00:00:00.000Z',
}

let update: MockInstance<typeof accountApi.update>

/** A signed-in account on a library that has its default notebook. */
async function signedIn(profile: AuthUser = user) {
  vi.spyOn(authApi, 'me').mockResolvedValue(profile)
  update = vi
    .spyOn(accountApi, 'update')
    .mockImplementation((input) => Promise.resolve({ ...profile, ...input } as AuthUser))
  await useAuthStore().load()
  const notebooks = useNotebooksStore()
  await notebooks.ensureDefault('Inbox')
  await eventually(() => expect(notebooks.defaultNotebook).not.toBeNull())
  return useOnboardingStore()
}

beforeEach(async () => {
  vi.mocked(connectRealtime).mockClear()
  await startTestLibrary()
})
afterEach(async () => {
  useAgentsStore().stop()
  await useLibraryStore().stop()
  vi.restoreAllMocks()
})

const db = () => useLocalDatabase()
const live = <T extends { deleted_at: string | null }>(rows: T[]) =>
  rows.filter((row) => row.deleted_at === null)

describe('opening', () => {
  test('opens by itself for an account that has not been through it', async () => {
    const onboarding = await signedIn()

    onboarding.openIfNeeded()

    expect(onboarding.open).toBe(true)
    expect(onboarding.step).toBe('welcome')
  })

  test('stays closed for an account that completed it', async () => {
    const onboarding = await signedIn({ ...user, onboardingCompleted: true })

    onboarding.openIfNeeded()

    expect(onboarding.open).toBe(false)
  })

  test('waits for the theme step', async () => {
    const onboarding = await signedIn({ ...user, themeStepSeen: false })

    onboarding.openIfNeeded()

    expect(onboarding.open).toBe(false)
  })

  test('stays closed without a signed-in user', () => {
    const onboarding = useOnboardingStore()

    onboarding.openIfNeeded()

    expect(onboarding.open).toBe(false)
  })

  test('dismissed with Escape, it records nothing and does not reopen before the next load', async () => {
    const onboarding = await signedIn()
    onboarding.openIfNeeded()

    onboarding.dismiss()
    onboarding.openIfNeeded()

    expect(onboarding.open).toBe(false)
    expect(useAuthStore().user?.onboardingCompleted).toBe(false)
    expect(update).not.toHaveBeenCalledWith(expect.objectContaining({ onboardingCompleted: true }))
  })

  test('relaunched from the help, it opens at the first step without touching the account', async () => {
    const onboarding = await signedIn({ ...user, onboardingCompleted: true })
    useTourStore().start('wide')
    onboarding.next()

    onboarding.relaunch()

    expect(onboarding.open).toBe(true)
    expect(onboarding.stepIndex).toBe(0)
    expect(useTourStore().active).toBe(false)
    expect(update).not.toHaveBeenCalled()
  })
})

describe('steps and choices', () => {
  test('moves between the five steps and knows the last one', async () => {
    const onboarding = await signedIn()

    onboarding.back()
    expect(onboarding.step).toBe('welcome')
    onboarding.next()
    expect(onboarding.step).toBe('structures')
    ;[1, 2, 3, 4].map(() => onboarding.next())

    expect(onboarding.step).toBe('tour')
    expect(onboarding.isLastStep).toBe(true)
  })

  test('picks several structures, kept in their order, and unpicks them', async () => {
    const onboarding = await signedIn()

    onboarding.toggleStructure('journal')
    onboarding.toggleStructure('product')
    expect(onboarding.selected).toEqual(['product', 'journal'])
    onboarding.toggleStructure('journal')

    expect(onboarding.selected).toEqual(['product'])
  })
})

describe('skipping', () => {
  test('records the assistant as done and creates nothing', async () => {
    const onboarding = await signedIn()
    onboarding.openIfNeeded()
    onboarding.toggleStructure('product')

    onboarding.skip()

    expect(onboarding.open).toBe(false)
    expect(useAuthStore().user?.onboardingCompleted).toBe(true)
    await eventually(() => expect(update).toHaveBeenCalledWith({ onboardingCompleted: true }))
    expect(await db().templates.count()).toBe(0)
    expect(await db().notebooks.count()).toBe(1)
    expect(useTourStore().active).toBe(false)
  })

  test('is ignored while the starter content is being written', async () => {
    const onboarding = await signedIn()
    onboarding.openIfNeeded()
    let release: (() => void) | null = null
    vi.spyOn(useLibraryStore(), 'transact').mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve))
    )
    onboarding.toggleStructure('product')

    const finishing = onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    await eventually(() => expect(release).not.toBeNull())
    onboarding.skip()
    expect(onboarding.open).toBe(true)
    expect(useAuthStore().user?.onboardingCompleted).toBe(false)
    ;(release as (() => void) | null)?.()
    await finishing

    expect(useAuthStore().user?.onboardingCompleted).toBe(true)
    expect(onboarding.open).toBe(false)
    expect(update).toHaveBeenCalledTimes(1)
  })

  test('closing is ignored while the starter content is being written', async () => {
    const onboarding = await signedIn()
    onboarding.openIfNeeded()
    let release: (() => void) | null = null
    vi.spyOn(useLibraryStore(), 'transact').mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve))
    )
    onboarding.toggleStructure('product')

    const finishing = onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    await eventually(() => expect(release).not.toBeNull())
    onboarding.dismiss()
    expect(onboarding.open).toBe(true)
    ;(release as (() => void) | null)?.()
    await finishing

    expect(onboarding.open).toBe(false)
  })

  test('does not come back once skipped', async () => {
    const onboarding = await signedIn()
    onboarding.skip()

    onboarding.openIfNeeded()

    expect(onboarding.open).toBe(false)
  })
})

describe('finishing', () => {
  test('fails after a bounded wait when the first pull never completes, to retry or skip', async () => {
    const onboarding = await signedIn()
    onboarding.openIfNeeded()
    vi.spyOn(useSyncStore(), 'waitForInitialSync').mockReturnValue(new Promise<void>(() => undefined))
    vi.useFakeTimers()

    const finishing = onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    expect(onboarding.applying).toBe(true)
    await vi.advanceTimersByTimeAsync(initialSyncTimeoutMs)
    const closed = await finishing
    vi.useRealTimers()

    expect(closed).toBe(false)
    expect(onboarding.applying).toBe(false)
    expect(onboarding.applyFailed).toBe(true)
    expect(onboarding.open).toBe(true)
    onboarding.skip()
    expect(onboarding.open).toBe(false)
  })

  test('creates the chosen structures and the agent example, each write with its outbox entry', async () => {
    const onboarding = await signedIn()
    onboarding.toggleStructure('product')
    const outboxBefore = await db().outbox.count()

    const closed = await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    expect(closed).toBe(true)
    const notebooks = await db().notebooks.toArray()
    expect(notebooks.map((item) => item.name)).toEqual(
      expect.arrayContaining(['Inbox', 'Product', 'Features', 'Bugs', 'Decisions', 'Release notes'])
    )
    const templates = (await db().templates.toArray()).map((item) => item.title)
    expect(templates.toSorted()).toEqual(
      ['Bug report', 'Decision record (ADR)', 'Feature spec', 'Implementation plan'].toSorted()
    )
    const tags = (await db().tags.toArray()).map((item) => item.name)
    expect(tags.toSorted()).toEqual(['bug', 'decision', 'feature', 'plan'])
    const [note] = await db().notes.toArray()
    expect(note).toMatchObject({ title: 'Plan with your agent', user_id: TEST_USER_ID })
    expect(notebooks.find((item) => item.id === note?.notebook_id)?.name).toBe('Inbox')
    expect(await db().note_tags.count()).toBe(1)
    const written = 5 + 3 + 1 + 4 + 1 + 1
    expect((await db().outbox.count()) - outboxBefore).toBe(written)
  })

  test('adds the templates of the gallery themes picked, marked as copies of the gallery', async () => {
    const onboarding = await signedIn()
    onboarding.includesAgentExample = false
    onboarding.toggleStructure('product')
    onboarding.toggleTheme('life')
    onboarding.toggleTheme('dev')
    expect(onboarding.selectedThemes).toEqual(['dev', 'life'])

    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    const keys = (await db().templates.toArray()).map((item) => item.catalog_key)
    expect(keys.toSorted()).toEqual(
      [
        'bug-report',
        'code-review',
        'decision-record',
        'feature-spec',
        'home-project',
        'recipe',
        'trip-plan',
        'workout-log',
      ].toSorted()
    )
  })

  test('a structure picked after a gallery theme files the templates of that theme', async () => {
    const onboarding = await signedIn()
    onboarding.includesAgentExample = false
    onboarding.toggleTheme('dev')
    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    onboarding.toggleStructure('product')

    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    const reports = (await db().templates.toArray()).filter((item) => item.catalog_key === 'bug-report')
    expect(reports).toHaveLength(1)
    expect(reports[0]?.body).toContain('notebook: ["Product", "Bugs"]')
  })

  test('creates the default notebook first on a fresh local database, for the example note', async () => {
    vi.spyOn(authApi, 'me').mockResolvedValue(user)
    update = vi.spyOn(accountApi, 'update').mockResolvedValue({ ...user, onboardingCompleted: true })
    await useAuthStore().load()
    const onboarding = useOnboardingStore()

    const closed = await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    expect(closed).toBe(true)
    const notebooks = await db().notebooks.toArray()
    const fallback = notebooks.find((item) => item.is_default)
    expect(fallback?.name).toBe('Notes')
    const [note] = await db().notes.toArray()
    expect(note).toMatchObject({ title: 'Plan with your agent', notebook_id: fallback?.id })
  })

  test('records the assistant as done and closes', async () => {
    const onboarding = await signedIn()
    onboarding.openIfNeeded()

    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    expect(onboarding.open).toBe(false)
    expect(useAuthStore().user?.onboardingCompleted).toBe(true)
    expect(useTourStore().active).toBe(false)
  })

  test('leads into the tour when asked', async () => {
    const onboarding = await signedIn()

    await onboarding.finish({ locale: 'en', tour: true, defaultNotebookName: 'Notes' })

    expect(useTourStore().active).toBe(true)
  })

  test('creates the content in the language asked for', async () => {
    const onboarding = await signedIn()
    onboarding.toggleStructure('learning')

    await onboarding.finish({ locale: 'fr', tour: false, defaultNotebookName: 'Notes' })

    expect((await db().notebooks.toArray()).map((item) => item.name)).toContain('Apprentissage')
    expect((await db().notes.toArray()).map((item) => item.title)).toEqual(['Planifier avec votre agent'])
  })

  test('names the project notebook as typed, and falls back to the proposed name', async () => {
    const onboarding = await signedIn()
    onboarding.toggleStructure('agent-project')
    onboarding.includesAgentExample = false
    onboarding.projectName = '  Blog  '

    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    onboarding.projectName = '   '
    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    const names = (await db().notebooks.toArray()).map((item) => item.name)
    expect(names).toEqual(expect.arrayContaining(['Blog', 'My website']))
    expect(await db().notes.count()).toBe(0)
  })

  test('creates nothing when nothing is chosen', async () => {
    const onboarding = await signedIn()
    onboarding.includesAgentExample = false
    const outboxBefore = await db().outbox.count()

    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    expect(await db().outbox.count()).toBe(outboxBefore)
    expect(useAuthStore().user?.onboardingCompleted).toBe(true)
  })

  test('applied a second time, it adds nothing', async () => {
    const onboarding = await signedIn()
    onboarding.toggleStructure('product')
    onboarding.toggleStructure('journal')
    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    const counts = async () => [
      await db().notebooks.count(),
      await db().tags.count(),
      await db().templates.count(),
      await db().notes.count(),
      await db().note_tags.count(),
      await db().outbox.count(),
    ]
    const before = await counts()

    onboarding.relaunch()
    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    expect(await counts()).toEqual(before)
  })

  // Regression (issue #142): the identifiers held the language, so French added a second set.
  test('applied again in another language, it adds nothing', async () => {
    const onboarding = await signedIn()
    onboarding.toggleStructure('product')
    onboarding.toggleStructure('agent-project')
    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    const before = await db().outbox.count()

    await onboarding.finish({ locale: 'fr', tour: false, defaultNotebookName: 'Notes' })

    expect(await db().outbox.count()).toBe(before)
  })

  test('reads no note body to find the starter notes already there', async () => {
    const onboarding = await signedIn()
    const read = vi.spyOn(db().notes, 'toArray')

    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    expect(read).not.toHaveBeenCalled()
  })

  test('creates again, once, a starter notebook deleted for good', async () => {
    const onboarding = await signedIn()
    onboarding.toggleStructure('learning')
    onboarding.includesAgentExample = false
    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    const tools = (await db().notebooks.toArray()).find((item) => item.name === 'Tools')
    await useNotebooksStore().remove(tools?.id ?? '')

    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })
    await onboarding.finish({ locale: 'en', tour: false, defaultNotebookName: 'Notes' })

    const again = live(await db().notebooks.toArray()).filter((item) => item.name === 'Tools')
    expect(again).toHaveLength(1)
    expect(again[0]?.id).not.toBe(tools?.id)
  })

  test('a failed write keeps the assistant open and records nothing', async () => {
    const onboarding = await signedIn()
    onboarding.openIfNeeded()
    vi.spyOn(useLibraryStore(), 'transact').mockRejectedValueOnce(new Error('quota'))

    const closed = await onboarding.finish({ locale: 'en', tour: true, defaultNotebookName: 'Notes' })

    expect(closed).toBe(false)
    expect(onboarding.open).toBe(true)
    expect(onboarding.applyFailed).toBe(true)
    expect(onboarding.applying).toBe(false)
    expect(useAuthStore().user?.onboardingCompleted).toBe(false)
    expect(useTourStore().active).toBe(false)
  })
})

describe('agent step', () => {
  beforeEach(() => void vi.spyOn(tokensApi, 'list').mockResolvedValue([]))
  const created = {
    token: {
      id: 7,
      name: 'My first agent',
      ability: 'read_write' as const,
      created_at: '',
      last_used_at: null,
    },
    secret: 'cpn_secret',
  }

  function activity(tokenId: number): AgentActivity {
    return {
      id: `activity-${tokenId}`,
      user_id: TEST_USER_ID,
      sync_seq: 1,
      token_id: tokenId,
      token_name: 'x',
      tool: 'list_notebooks',
      action: 'read',
      note_id: null,
      created_at: new Date().toISOString(),
    }
  }

  test('creates one read-write token and keeps its secret', async () => {
    const create = vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()

    await onboarding.setUpAgent('en')

    expect(create).toHaveBeenCalledWith({ name: 'My first agent', ability: 'read_write' })
    expect(onboarding.agentStatus).toBe('ready')
    expect(onboarding.agentToken).toEqual({ id: 7, name: 'My first agent', secret: 'cpn_secret' })
    expect(onboarding.agentConnected).toBe(false)
  })

  test('never creates a second token: asked again, back and forth, or while one is being created', async () => {
    const create = vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()

    await Promise.all([onboarding.setUpAgent('en'), onboarding.setUpAgent('en')])
    onboarding.back()
    onboarding.next()
    onboarding.relaunch()
    await onboarding.setUpAgent('en')

    expect(create).toHaveBeenCalledOnce()
    expect(onboarding.agentToken?.secret).toBe('cpn_secret')
  })

  test('ignores a signal heard under the name before the token was created', async () => {
    vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()
    useAgentsStore().receive({
      type: 'agent_activity',
      action: 'read',
      note_id: null,
      token_name: 'My first agent',
    })

    await onboarding.setUpAgent('en')

    expect(onboarding.agentConnected).toBe(false)
  })

  test('shows the agent as connected at the first live signal of that token', async () => {
    vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()
    await onboarding.setUpAgent('en')
    const agents = useAgentsStore()

    agents.receive({ type: 'agent_activity', action: 'read', note_id: null, token_name: 'another agent' })
    expect(onboarding.agentConnected).toBe(false)
    agents.receive({ type: 'agent_activity', action: 'read', note_id: null, token_name: 'My first agent' })

    expect(onboarding.agentConnected).toBe(true)
  })

  test('shows the agent as connected once a pulled activity row names the token', async () => {
    vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()
    await onboarding.setUpAgent('en')

    await db().agent_activity.bulkPut([activity(3)])
    await eventually(() => expect(useLibraryStore().agentActivity).toHaveLength(1))
    expect(onboarding.agentConnected).toBe(false)
    await db().agent_activity.bulkPut([activity(7)])

    await eventually(() => expect(onboarding.agentConnected).toBe(true))
  })

  test('a token answered after sign-out is dropped, its secret never shown to the next account', async () => {
    let answer: (value: typeof created) => void = () => undefined
    vi.spyOn(tokensApi, 'create').mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const onboarding = await signedIn()

    const pending = onboarding.setUpAgent('en')
    await useLibraryStore().stop()
    answer(created)
    await pending

    expect(onboarding.agentToken).toBeNull()
    expect(onboarding.agentStatus).toBe('idle')
  })

  test('a token answered after sign-out leaves the step idle at once, without waiting for the reset', async () => {
    let answer: (value: typeof created) => void = () => undefined
    vi.spyOn(tokensApi, 'create').mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const onboarding = await signedIn()

    const pending = onboarding.setUpAgent('en')
    await useLibraryStore().stop()
    answer(created)
    await pending

    expect(onboarding.agentStatus).toBe('idle')
  })

  test('a token of that name already on the account is reported, not replaced', async () => {
    vi.spyOn(tokensApi, 'create').mockRejectedValue(new ApiError(409, 'E_TOKEN_NAME_TAKEN'))
    const onboarding = await signedIn()

    await onboarding.setUpAgent('en')

    expect(onboarding.agentStatus).toBe('exists')
    expect(onboarding.existingTokenName).toBe('My first agent')
    expect(onboarding.agentToken).toBeNull()
  })

  // Regression (issue #142): the name of the token follows the language.
  test('a token made by the assistant in another language is reported, not doubled', async () => {
    vi.mocked(tokensApi.list).mockResolvedValue([{ ...created.token, name: 'Mon premier agent' }])
    const create = vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()

    await onboarding.setUpAgent('en')

    expect(onboarding.agentStatus).toBe('exists')
    expect(onboarding.existingTokenName).toBe('Mon premier agent')
    expect(create).not.toHaveBeenCalled()
  })

  test('the tokens listed after sign-out create nothing for the next account', async () => {
    let answer: (value: []) => void = () => undefined
    vi.mocked(tokensApi.list).mockReturnValue(new Promise((resolve) => (answer = resolve)))
    const create = vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()

    const pending = onboarding.setUpAgent('en')
    await useLibraryStore().stop()
    answer([])
    await pending

    expect(create).not.toHaveBeenCalled()
    expect(onboarding.agentStatus).toBe('idle')
  })

  test('a failure (offline) can be tried again', async () => {
    const create = vi.spyOn(tokensApi, 'create').mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const onboarding = await signedIn()

    await onboarding.setUpAgent('en')
    expect(onboarding.agentStatus).toBe('failed')
    create.mockResolvedValue(created)
    await onboarding.setUpAgent('en')

    expect(onboarding.agentStatus).toBe('ready')
  })

  test('choices and the secret go away with the account', async () => {
    vi.spyOn(tokensApi, 'create').mockResolvedValue(created)
    const onboarding = await signedIn()
    onboarding.openIfNeeded()
    onboarding.toggleStructure('product')
    onboarding.projectName = 'Blog'
    await onboarding.setUpAgent('en')

    await useLibraryStore().stop()

    expect(onboarding.open).toBe(false)
    expect(onboarding.selected).toEqual([])
    expect(onboarding.projectName).toBe('')
    expect(onboarding.agentToken).toBeNull()
    expect(onboarding.agentStatus).toBe('idle')
  })
})
