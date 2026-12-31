import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  appendToBody,
  changedNoteFields,
  fieldOverLimit,
  tagLinkChanges,
  renderTemplate,
  type NoteStatus,
} from '@calepin/shared'
import Note from '#models/note'
import NoteTag from '#models/note_tag'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import AgentLibraryService, { tokenAuthor } from '#services/agent_library_service'
import { toIsoDateTime, toIsoDateTimeOrNull } from '#helpers/iso_date_time'
import { NoteNotFoundError } from '#exceptions/note_errors'
import { FieldTooLongError, StaleNoteRevisionError } from '#exceptions/agent_errors'
import type {
  AgentCaller,
  AgentNoteView,
  AgentNoteWrite,
  CreateAgentNoteInput,
  UpdateAgentNoteInput,
} from '#types/agents'

/** Fields of a new note, a template's notebook path included. */
interface TemplatedFields extends Omit<CreateAgentNoteInput, 'template'> {
  /** Path from the top level, used when the call names no notebook. */
  notebookPath?: string[] | null
}

/** Note fields an agent may change, as model attributes. */
type NoteChanges = Partial<Pick<Note, 'title' | 'body' | 'status' | 'notebookId' | 'trashedAt'>>

/**
 * Notes as the MCP tools read and write them (SPEC §10). Writes run inside
 * `EntityWriteService.transaction()`, reads in the transaction `ToolRunner`
 * gives them, outside the sync lock for a reading tool. Every write goes
 * through the sync write path (revision, `sync_seq`, history authored by
 * the token) and sets `agent_unread`.
 */
@inject()
export default class AgentNoteService {
  constructor(
    private writer: EntityWriteService,
    private library: AgentLibraryService
  ) {}

  /** A live note of the user (trashed ones included). */
  async find(trx: TransactionClientContract, userId: string, id: string): Promise<Note> {
    const note = await new OwnedRepository(Note, userId, trx)
      .query()
      .where('notes.id', id)
      .whereNull('notes.deleted_at')
      .first()
    if (!note) throw new NoteNotFoundError()
    return note
  }

  /** The note with its notebook name and tag names. */
  async view(trx: TransactionClientContract, userId: string, note: Note): Promise<AgentNoteView> {
    const notebooks = await this.library.notebooks(trx, userId)
    const notebook = notebooks.find((candidate) => candidate.id === note.notebookId)
    const tagNames = await this.tagNames(trx, userId, [note.id])
    return {
      id: note.id,
      title: note.title,
      body: note.body,
      status: note.status,
      pinned: note.pinned,
      notebook: { id: note.notebookId, name: notebook?.name ?? '' },
      tags: tagNames.get(note.id) ?? [],
      revision: note.revision,
      created_at: toIsoDateTime(note.createdAt),
      updated_at: toIsoDateTime(note.updatedAt),
      trashed_at: toIsoDateTimeOrNull(note.trashedAt),
    }
  }

  /** Tag names of each note, by name. */
  async tagNames(
    trx: TransactionClientContract,
    userId: string,
    noteIds: readonly string[]
  ): Promise<Map<string, string[]>> {
    if (noteIds.length === 0) return new Map()
    const links = await new OwnedRepository(NoteTag, userId, trx)
      .query()
      .whereIn('note_tags.note_id', [...noteIds])
      .whereNull('note_tags.deleted_at')
    const userTags = await this.library.tags(trx, userId)
    const tags = new Map(userTags.map((tag) => [tag.id, tag.name]))
    const named = links.flatMap((link) => {
      const name = tags.get(link.tagId)
      return name === undefined ? [] : [{ noteId: link.noteId, name }]
    })
    const grouped = Map.groupBy(named, (entry) => entry.noteId)
    return new Map(
      [...grouped].map(([noteId, entries]) => [
        noteId,
        entries.map((entry) => entry.name).toSorted((a, b) => a.localeCompare(b)),
      ])
    )
  }

  /**
   * Creates a note, from a template when one is given: the template's
   * title, body, tags, notebook and status apply unless the call sets
   * them, its dates rendered in the user's time zone.
   */
  async create(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: CreateAgentNoteInput
  ): Promise<Note> {
    const fields = await this.withTemplate(trx, caller, input)
    const notebook =
      (fields.notebook === undefined && fields.notebookPath
        ? await this.library.notebookAtPath(trx, caller, fields.notebookPath)
        : null) ?? (await this.library.resolveNotebook(trx, caller.user.id, fields.notebook))
    const now = DateTime.now()
    const note = await this.writer.create(new OwnedRepository(Note, caller.user.id, trx), {
      attributes: {
        id: uuidv7(),
        title: fields.title ?? '',
        body: fields.body ?? '',
        status: fields.status ?? 'none',
        notebookId: notebook.id,
        agentUnread: true,
        createdAt: now,
        updatedAt: now,
      },
      author: tokenAuthor(caller),
    })
    await this.setTags(trx, caller, note.id, fields.tags ?? [])
    return note
  }

  /**
   * Changes a note if `base_revision` is still its revision; otherwise
   * nothing is written and the current version is reported. Only the
   * fields that actually differ are written: a call that changes nothing
   * takes no revision. Tags live in their own rows: changing only them
   * leaves the note's revision (and other agents' `base_revision`) as is.
   */
  async update(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: UpdateAgentNoteInput
  ): Promise<AgentNoteWrite> {
    const note = await this.find(trx, caller.user.id, input.id)
    if (note.revision !== input.base_revision) {
      throw new StaleNoteRevisionError(note.revision, await this.view(trx, caller.user.id, note))
    }
    const tagsChanged =
      input.tags === undefined ? false : await this.setTags(trx, caller, note.id, input.tags)
    const fields = changedNoteFields(note, {
      title: input.title,
      body: input.body,
      status: input.status,
    })
    if (Object.keys(fields).length === 0) return { note, changed: tagsChanged }
    return { note: await this.write(trx, caller, note, fields), changed: true }
  }

  /**
   * Adds text at the end of a note, on a new line. Refused when the body
   * would outgrow what the apps accept.
   */
  async append(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: { id: string; text: string }
  ): Promise<Note> {
    const note = await this.find(trx, caller.user.id, input.id)
    const body = appendToBody(note.body, input.text)
    const over = fieldOverLimit({ body })
    if (over) throw new FieldTooLongError(over.field, over.limit)
    return this.write(trx, caller, note, { body })
  }

  /** Sets a note's status; nothing is written when it already has it. */
  async setStatus(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: { id: string; status: NoteStatus }
  ): Promise<AgentNoteWrite> {
    const note = await this.find(trx, caller.user.id, input.id)
    if (note.status === input.status) return { note, changed: false }
    return { note: await this.write(trx, caller, note, { status: input.status }), changed: true }
  }

  /**
   * Moves a note to the trash; it is never deleted for good by an agent.
   * A note already in the trash is left as it is.
   */
  async trash(
    trx: TransactionClientContract,
    caller: AgentCaller,
    id: string
  ): Promise<AgentNoteWrite> {
    const note = await this.find(trx, caller.user.id, id)
    if (note.trashedAt) return { note, changed: false }
    return {
      note: await this.write(trx, caller, note, { trashedAt: DateTime.now() }),
      changed: true,
    }
  }

  private async write(
    trx: TransactionClientContract,
    caller: AgentCaller,
    note: Note,
    changes: NoteChanges
  ): Promise<Note> {
    return this.writer.update(new OwnedRepository(Note, caller.user.id, trx), note, {
      attributes: { ...changes, agentUnread: true },
      author: tokenAuthor(caller),
    })
  }

  /**
   * Makes the note carry exactly these tags (created when missing);
   * whether a link was added or removed.
   */
  private async setTags(
    trx: TransactionClientContract,
    caller: AgentCaller,
    noteId: string,
    names: readonly string[]
  ): Promise<boolean> {
    const userId = caller.user.id
    const links = new OwnedRepository(NoteTag, userId, trx)
    const tags = await this.library.ensureTags(trx, caller, names)
    const current = await links
      .query()
      .where('note_tags.note_id', noteId)
      .whereNull('note_tags.deleted_at')
    const changes = tagLinkChanges(
      current,
      tags.map((tag) => tag.id)
    )
    // One write at a time: each takes the next sync_seq.
    for (const link of current.filter((row) => changes.remove.includes(row.id))) {
      await this.writer.update(links, link, {
        attributes: { deletedAt: DateTime.now() },
        author: tokenAuthor(caller),
      })
    }
    for (const tagId of changes.add) {
      const now = DateTime.now()
      await this.writer.create(links, {
        attributes: { id: uuidv7(), noteId, tagId, createdAt: now, updatedAt: now },
        author: tokenAuthor(caller),
      })
    }
    return changes.add.length > 0 || changes.remove.length > 0
  }

  /**
   * Fields of a new note once its template (if any) is rendered. The
   * template's own fields skip the tool's argument limits: they are
   * checked here.
   */
  private async withTemplate(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: CreateAgentNoteInput
  ): Promise<TemplatedFields> {
    if (input.template === undefined) return input
    const template = await this.library.findTemplate(trx, caller.user.id, input.template)
    const rendered = renderTemplate(template.body, {
      now: new Date(),
      locale: caller.user.locale,
      timeZone: caller.user.timeZone,
    })
    const fields: TemplatedFields = {
      title: input.title ?? (rendered.title || template.title),
      body: input.body ?? rendered.body,
      tags: input.tags ?? rendered.tags,
      status: input.status ?? rendered.status ?? undefined,
      notebook: input.notebook,
      notebookPath: input.notebook === undefined ? rendered.notebook : null,
    }
    const over = fieldOverLimit(fields)
    if (over) throw new FieldTooLongError(over.field, over.limit, 'template')
    return fields
  }
}
