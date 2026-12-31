import { inject } from '@adonisjs/core'
import { DateTime } from 'luxon'
import { v7 as uuidv7 } from 'uuid'
import type { TransactionClientContract } from '@adonisjs/lucid/types/database'
import {
  defaultNotebook,
  matchNotebook,
  uniqueTagNames,
  walkNotebookPath,
  pastelForId,
  type PastelToken,
  type RevisionAuthor,
} from '@calepin/shared'
import Notebook from '#models/notebook'
import Tag from '#models/tag'
import Template from '#models/template'
import OwnedRepository from '#services/owned_repository'
import EntityWriteService from '#services/entity_write_service'
import {
  AmbiguousNotebookError,
  NoNotebookError,
  NotebookNotFoundError,
  TagNameTakenError,
  TemplateNotFoundError,
} from '#exceptions/agent_errors'
import type { AgentCaller } from '#types/agents'

/** Revision author of an agent's writes. */
export function tokenAuthor(caller: AgentCaller): RevisionAuthor {
  return { kind: 'token', name: caller.tokenName }
}

/**
 * Notebooks, tags and templates as the MCP tools see them (SPEC §10).
 * Writes run inside `EntityWriteService.transaction()`, reads in the
 * transaction `ToolRunner` gives them, outside the sync lock for a reading
 * tool. All go through the owner scope: another user's entity is reported
 * as missing.
 */
@inject()
export default class AgentLibraryService {
  constructor(private writer: EntityWriteService) {}

  /** Live notebooks, by position. */
  async notebooks(trx: TransactionClientContract, userId: string): Promise<Notebook[]> {
    return new OwnedRepository(Notebook, userId, trx)
      .query()
      .whereNull('notebooks.deleted_at')
      .orderBy('notebooks.position')
      .orderBy('notebooks.created_at')
  }

  /**
   * The notebook an agent designates (id or name), or the default one
   * when it designates none.
   */
  async resolveNotebook(
    trx: TransactionClientContract,
    userId: string,
    reference: string | undefined
  ): Promise<Notebook> {
    const notebooks = await this.notebooks(trx, userId)
    if (reference === undefined) {
      const fallback = defaultNotebook(notebooks)
      if (!fallback) throw new NoNotebookError()
      return fallback
    }
    const match = matchNotebook(notebooks, reference)
    if (match.kind === 'missing') throw new NotebookNotFoundError(reference)
    if (match.kind === 'ambiguous') {
      throw new AmbiguousNotebookError(
        reference,
        match.candidates.map((notebook) => notebook.id)
      )
    }
    return match.notebook
  }

  /** Creates a notebook, last among its siblings. */
  async createNotebook(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: { name: string; parent?: string } | { name: string; parentId: string | null }
  ): Promise<Notebook> {
    const userId = caller.user.id
    const parentId = 'parentId' in input ? input.parentId : await this.parentId(trx, userId, input)
    const notebooks = await this.notebooks(trx, userId)
    const siblings = notebooks.filter((notebook) => notebook.parentId === parentId)
    const now = DateTime.now()
    return this.writer.create(new OwnedRepository(Notebook, userId, trx), {
      attributes: {
        id: uuidv7(),
        name: input.name,
        parentId,
        position: Math.max(0, ...siblings.map((notebook) => notebook.position)) + 1,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      },
      author: tokenAuthor(caller),
    })
  }

  /**
   * Notebook at the end of a template's path, created with its missing
   * parents (as the apps do, SPEC §8.6).
   */
  async notebookAtPath(
    trx: TransactionClientContract,
    caller: AgentCaller,
    path: readonly string[]
  ): Promise<Notebook | null> {
    const walk = walkNotebookPath(await this.notebooks(trx, caller.user.id), path)
    let parent = walk.parent
    // One at a time: each notebook is the parent of the next.
    for (const name of walk.missing) {
      parent = await this.createNotebook(trx, caller, { name, parentId: parent?.id ?? null })
    }
    return parent
  }

  /** Renames a notebook designated by id. */
  async renameNotebook(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: { id: string; name: string }
  ): Promise<Notebook> {
    const notebooks = await this.notebooks(trx, caller.user.id)
    const notebook = notebooks.find((candidate) => candidate.id === input.id)
    if (!notebook) throw new NotebookNotFoundError(input.id)
    return this.writer.update(new OwnedRepository(Notebook, caller.user.id, trx), notebook, {
      attributes: { name: input.name },
      author: tokenAuthor(caller),
    })
  }

  /** Live tags, by name. */
  async tags(trx: TransactionClientContract, userId: string): Promise<Tag[]> {
    return new OwnedRepository(Tag, userId, trx)
      .query()
      .whereNull('tags.deleted_at')
      .orderByRaw('lower(tags.name)')
  }

  /** Creates a tag; its name is unique per user, ignoring case. */
  async createTag(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: { name: string; color?: PastelToken }
  ): Promise<Tag> {
    const name = input.name.trim()
    const tags = await this.tags(trx, caller.user.id)
    const taken = tags.some((tag) => tag.name.toLocaleLowerCase() === name.toLocaleLowerCase())
    if (taken) throw new TagNameTakenError(name)
    return this.insertTag(trx, caller, { name, color: input.color })
  }

  /**
   * The tags with these names, created when missing (in the order given,
   * each name once).
   */
  async ensureTags(
    trx: TransactionClientContract,
    caller: AgentCaller,
    names: readonly string[]
  ): Promise<Tag[]> {
    const tags = await this.tags(trx, caller.user.id)
    const existing = new Map(tags.map((tag) => [tag.name.toLocaleLowerCase(), tag]))
    const found: Tag[] = []
    // One at a time: each creation takes the next sync_seq.
    for (const name of uniqueTagNames(names)) {
      found.push(
        existing.get(name.toLocaleLowerCase()) ?? (await this.insertTag(trx, caller, { name }))
      )
    }
    return found
  }

  /** Live templates, by title. */
  async templates(trx: TransactionClientContract, userId: string): Promise<Template[]> {
    return new OwnedRepository(Template, userId, trx)
      .query()
      .whereNull('templates.deleted_at')
      .orderByRaw('lower(templates.title)')
  }

  async findTemplate(
    trx: TransactionClientContract,
    userId: string,
    id: string
  ): Promise<Template> {
    const templates = await this.templates(trx, userId)
    const template = templates.find((candidate) => candidate.id === id)
    if (!template) throw new TemplateNotFoundError()
    return template
  }

  private async parentId(
    trx: TransactionClientContract,
    userId: string,
    input: { parent?: string }
  ): Promise<string | null> {
    if (input.parent === undefined) return null
    const parent = await this.resolveNotebook(trx, userId, input.parent)
    return parent.id
  }

  private async insertTag(
    trx: TransactionClientContract,
    caller: AgentCaller,
    input: { name: string; color?: PastelToken }
  ): Promise<Tag> {
    const id = uuidv7()
    const now = DateTime.now()
    return this.writer.create(new OwnedRepository(Tag, caller.user.id, trx), {
      attributes: {
        id,
        name: input.name,
        color: input.color ?? pastelForId(id),
        createdAt: now,
        updatedAt: now,
      },
      author: tokenAuthor(caller),
    })
  }
}
