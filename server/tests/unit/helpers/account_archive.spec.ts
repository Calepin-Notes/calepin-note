import { test } from '@japa/runner'
import type { Attachment, Note, Notebook } from '@calepin/shared'
import {
  accountArchiveHeaders,
  accountManifest,
  exportedSnapshot,
  planAccountArchive,
} from '#helpers/account_archive'
import type { AccountExportSnapshot } from '#types/account_export'

const base = {
  user_id: 'u1',
  revision: 1,
  sync_seq: 1,
  created_at: '2026-12-01T10:00:00.000Z',
  updated_at: '2026-12-02T10:00:00.000Z',
  deleted_at: null,
}

function notebook(id: string, name: string, parentId: string | null = null): Notebook {
  return { ...base, id, name, parent_id: parentId, position: 1, icon: null, is_default: false }
}

function note(id: string, title: string, notebookId: string, overrides: Partial<Note> = {}): Note {
  return {
    ...base,
    id,
    title,
    body: `body of ${title}`,
    status: 'none',
    pinned: false,
    notebook_id: notebookId,
    trashed_at: null,
    agent_unread: false,
    ...overrides,
  }
}

function attachment(id: string, noteId: string): Attachment {
  return {
    ...base,
    id,
    note_id: noteId,
    filename: 'shot.png',
    mime_type: 'image/png',
    size_bytes: 10,
    sha256: 'ab',
  }
}

function snapshot(): AccountExportSnapshot {
  return {
    profile: {
      id: 'u1',
      email: 'a@example.test',
      email_verified_at: null,
      locale: 'en',
      time_zone: 'UTC',
      theme: null,
      plan: 'free',
      two_factor_enabled: false,
      onboarding_completed_at: null,
      last_seen_version: null,
      mcp_enabled: true,
      assistant_settings: null,
      created_at: base.created_at,
    },
    notebooks: [notebook('work', 'Work'), notebook('empty', 'Empty', 'work')],
    notes: [
      note('plan', 'Plan', 'work'),
      note('old', 'Old', 'work', { trashed_at: '2026-12-03T00:00:00.000Z' }),
    ],
    tags: [{ ...base, id: 't1', name: 'idea', color: 'mint' }],
    note_tags: [
      { ...base, id: 'l1', note_id: 'plan', tag_id: 't1' },
      { ...base, id: 'l2', note_id: 'old', tag_id: 't1' },
    ],
    templates: [],
    assistant_prompts: [],
    attachments: [attachment('a1', 'plan'), attachment('a2', 'old')],
    revisions: [
      {
        id: 'r1',
        note_id: 'plan',
        revision: 1,
        title: 'Plan',
        body: 'v1',
        author: 'user',
        author_kind: 'user',
        created_at: base.created_at,
      },
      {
        id: 'r2',
        note_id: 'old',
        revision: 1,
        title: 'Old',
        body: 'v1',
        author: 'user',
        author_kind: 'user',
        created_at: base.created_at,
      },
    ],
    shared_links: [{ ...base, id: 's1', note_id: 'old', public_slug: 'slug', revoked_at: null }],
    access_tokens: [],
    agent_activity: [],
  }
}

test.group('Account archive helpers: exportedSnapshot', () => {
  test('leaves out trashed notes and what hangs off them', ({ assert }) => {
    const exported = exportedSnapshot(snapshot())

    assert.deepEqual(
      exported.notes.map((row) => row.id),
      ['plan']
    )
    assert.deepEqual(
      exported.note_tags.map((row) => row.id),
      ['l1']
    )
    assert.deepEqual(
      exported.attachments.map((row) => row.id),
      ['a1']
    )
    assert.deepEqual(
      exported.revisions.map((row) => row.id),
      ['r1']
    )
    assert.deepEqual(exported.shared_links, [])
  })

  test('leaves out deleted notes', ({ assert }) => {
    const source = snapshot()
    source.notes = [note('gone', 'Gone', 'work', { deleted_at: '2026-12-03T00:00:00.000Z' })]

    assert.deepEqual(exportedSnapshot(source).notes, [])
  })

  test('keeps notebooks, tags and agent activity whole', ({ assert }) => {
    const exported = exportedSnapshot(snapshot())

    assert.lengthOf(exported.notebooks, 2)
    assert.lengthOf(exported.tags, 1)
  })
})

test.group('Account archive helpers: planAccountArchive', () => {
  test('lays out the Markdown tree under the notes folder', ({ assert }) => {
    const plan = planAccountArchive(exportedSnapshot(snapshot()))

    assert.deepEqual(plan.folders, ['notes', 'notes/Work', 'notes/Work/Empty'])
    assert.deepEqual(
      plan.files.map((file) => file.path),
      ['notes/Work/Plan.md']
    )
    assert.deepEqual([...plan.notePaths], [['plan', 'notes/Work/Plan.md']])
  })

  test('writes each note with its front matter and its date', ({ assert }) => {
    const [file] = planAccountArchive(exportedSnapshot(snapshot())).files

    assert.equal(file!.mtime, base.updated_at)
    assert.include(file!.content, 'notebook:\n  - "Work"\n')
    assert.include(file!.content, 'tags:\n  - "idea"\n')
    assert.isTrue(file!.content.endsWith('---\n\nbody of Plan'))
  })

  test('plans only the notes folder for an empty account', ({ assert }) => {
    const empty = { ...snapshot(), notebooks: [], notes: [] }

    const plan = planAccountArchive(empty)

    assert.deepEqual(plan.folders, ['notes'])
    assert.deepEqual(plan.files, [])
  })
})

test.group('Account archive helpers: accountManifest', () => {
  test('describes the format, the date and every list', ({ assert }) => {
    const exported = exportedSnapshot(snapshot())

    const manifest = accountManifest(exported, {
      exportedAt: '2026-12-12T10:00:00.000Z',
      notes: new Map([['plan', 'notes/Work/Plan.md']]),
      attachments: new Map([['a1', 'attachments/a1/shot.png']]),
    })

    assert.equal(manifest.format, 'calepin-account-export')
    assert.equal(manifest.version, 1)
    assert.equal(manifest.exported_at, '2026-12-12T10:00:00.000Z')
    assert.deepEqual(manifest.profile, exported.profile)
    assert.deepEqual(manifest.revisions, exported.revisions)
  })

  test('gives each note its path and leaves its body to the file', ({ assert }) => {
    const manifest = accountManifest(exportedSnapshot(snapshot()), {
      exportedAt: '2026-12-12T10:00:00.000Z',
      notes: new Map([['plan', 'notes/Work/Plan.md']]),
      attachments: new Map(),
    })

    assert.lengthOf(manifest.notes, 1)
    assert.equal(manifest.notes[0]!.path, 'notes/Work/Plan.md')
    assert.notProperty(manifest.notes[0]!, 'body')
  })

  test('marks an attachment whose file was not written with a null path', ({ assert }) => {
    const manifest = accountManifest(exportedSnapshot(snapshot()), {
      exportedAt: '2026-12-12T10:00:00.000Z',
      notes: new Map(),
      attachments: new Map(),
    })

    assert.isNull(manifest.attachments[0]!.path)
  })
})

test.group('Account archive helpers: accountArchiveHeaders', () => {
  test('answers a ZIP download that no shared cache keeps', ({ assert }) => {
    assert.deepEqual(accountArchiveHeaders('calepin-notes-account-2026-12-12.zip'), {
      'Content-Type': 'application/zip',
      'Content-Disposition': 'attachment; filename="calepin-notes-account-2026-12-12.zip"',
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    })
  })
})
