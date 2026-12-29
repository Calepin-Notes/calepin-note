import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import type { NoteStatus } from '@calepin/shared'

/**
 * Fills the signed-in account through the real sync API (`POST
 * /api/sync/push`, 100 mutations per request like the app's engine), so a
 * test can start from thousands of notes without typing them. A reload
 * then pulls them like a fresh device would (SPEC §6).
 */
const pushBatchSize = 100

export interface SeedNote {
  title: string
  body: string
  /** Modification time; the list is sorted by it, newest first. */
  updatedAt: string
  /** `none` when left out. */
  status?: NoteStatus
}

interface Mutation {
  mutation_id: string
  entity: 'notebooks' | 'notes'
  op: 'upsert'
  id: string
  base_revision: number
  data: Record<string, unknown>
}

function notebookMutation(id: string, name: string, now: string): Mutation {
  return {
    mutation_id: randomUUID(),
    entity: 'notebooks',
    op: 'upsert',
    id,
    base_revision: 0,
    data: {
      name,
      parent_id: null,
      position: 1,
      icon: null,
      is_default: false,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    },
  }
}

function noteMutation(notebookId: string, note: SeedNote): Mutation {
  return {
    mutation_id: randomUUID(),
    entity: 'notes',
    op: 'upsert',
    id: randomUUID(),
    base_revision: 0,
    data: {
      title: note.title,
      body: note.body,
      status: note.status ?? 'none',
      pinned: false,
      notebook_id: notebookId,
      trashed_at: null,
      agent_unread: false,
      created_at: note.updatedAt,
      updated_at: note.updatedAt,
      deleted_at: null,
    },
  }
}

/** Id of the signed-in user (`X-Expected-User` of sync requests). */
function signedInUserId(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const response = await fetch('/api/auth/me', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    })
    return ((await response.json()) as { data: { id: string } }).data.id
  })
}

/** Sends one push from the page (session cookie, CSRF and expected user headers, like the app). */
async function push(page: Page, userId: string, mutations: Mutation[]): Promise<void> {
  const answer = await page.evaluate(
    async ({ batch, user }) => {
      const xsrf = decodeURIComponent(/(?:^|; )XSRF-TOKEN=([^;]*)/.exec(document.cookie)?.[1] ?? '')
      const response = await fetch('/api/sync/push', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-XSRF-TOKEN': xsrf,
          'X-Expected-User': user,
        },
        body: JSON.stringify({ mutations: batch }),
      })
      const text = await response.text()
      type Results = { results?: { status: string }[] }
      const payload = JSON.parse(text) as Results & { data?: Results }
      const results = payload.data?.results ?? payload.results ?? []
      return { accepted: results.filter((result) => result.status === 'accepted').length, text }
    },
    { batch: mutations, user: userId }
  )
  expect(answer.accepted, answer.text.slice(0, 500)).toBe(mutations.length)
}

/** Creates a notebook holding `notes` on the server; returns the notebook's id. */
export async function seedNotes(
  page: Page,
  notebookName: string,
  notes: readonly SeedNote[]
): Promise<string> {
  const userId = await signedInUserId(page)
  const notebookId = randomUUID()
  const mutations = [
    notebookMutation(notebookId, notebookName, new Date().toISOString()),
    ...notes.map((note) => noteMutation(notebookId, note)),
  ]
  for (let start = 0; start < mutations.length; start += pushBatchSize) {
    await push(page, userId, mutations.slice(start, start + pushBatchSize))
  }
  return notebookId
}
