import {
  base64Length,
  entityFieldLimits,
  isBase64,
  maxAttachmentBytes,
  maxAttachmentFilenameLength,
  noteStatuses,
  pastelTokens,
  type NoteStatus,
} from '@calepin/shared'
import type { PastelToken } from '@calepin/shared/brand'
import { LocalApiError } from './local_api_routes'

/**
 * Inputs of the local HTTP server's routes (SPEC §8.10), checked like the
 * MCP tools' arguments (`server/app/mcp/schemas.ts`): same fields, same
 * limits. Unknown fields are ignored. A refused input answers 422 with the
 * field and the reason; a body that is not a JSON object answers 400.
 */

/** Default and largest number of search results (as `search_notes`). */
export const localSearchLimits = { default: 20, max: 100 } as const

/** Longest search query and tag or notebook reference. */
const queryLength = 500

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Fields = Record<string, unknown>

function invalid(field: string, reason: string): LocalApiError {
  return new LocalApiError(422, 'invalid_input', { field, reason })
}

/** The JSON object of a request body; an empty body is an empty object. */
export function parseBody(raw: string): Fields {
  if (raw.trim() === '') return {}
  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    throw new LocalApiError(400, 'invalid_json')
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new LocalApiError(400, 'invalid_json')
  }
  return value as Fields
}

/** The query string's parameters, the first value of each. */
export function parseQuery(query: string): Fields {
  const params = new URLSearchParams(query)
  return Object.fromEntries([...params.keys()].map((key) => [key, params.get(key)]))
}

/** Whether the request's id names an entity: a UUID (anything else is never found). */
export function isEntityId(id: string | null): id is string {
  return id !== null && uuid.test(id)
}

function text(fields: Fields, field: string, max: number): string | undefined {
  const value = fields[field]
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') throw invalid(field, 'not_a_string')
  if (value.length > max) throw invalid(field, 'too_long')
  // PostgreSQL text cannot hold NUL: the sync would refuse the note.
  if (value.includes('\u0000')) throw invalid(field, 'nul_character')
  return value
}

function name(fields: Fields, field: string, max: number): string | undefined {
  const value = text(fields, field, max)
  if (value !== undefined && value.trim() === '') throw invalid(field, 'empty')
  return value
}

function required<T>(value: T | undefined, field: string): T {
  if (value === undefined) throw invalid(field, 'required')
  return value
}

function oneOf<T extends string>(fields: Fields, field: string, allowed: readonly T[]): T | undefined {
  const value = text(fields, field, queryLength)
  if (value === undefined) return undefined
  const found = allowed.find((item) => item === value)
  if (!found) throw invalid(field, 'unknown_value')
  return found
}

function tagList(fields: Fields, field: string): string[] | undefined {
  const value = fields[field]
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value) || value.length > 100) throw invalid(field, 'not_a_list')
  return value.map((item: unknown) =>
    required(name({ [field]: item }, field, entityFieldLimits.tagName), field)
  )
}

function integer(value: unknown, field: string, range: { min: number; max: number }): number {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  if (typeof number !== 'number' || !Number.isInteger(number)) throw invalid(field, 'not_an_integer')
  if (number < range.min || number > range.max) throw invalid(field, 'out_of_range')
  return number
}

function entityId(fields: Fields, field: string): string | undefined {
  const value = text(fields, field, 36)
  if (value !== undefined && !uuid.test(value)) throw invalid(field, 'not_an_id')
  return value
}

export interface SearchInput {
  query?: string
  tag?: string
  notebook?: string
  status?: NoteStatus
  limit: number
}

/** `GET /v1/notes`: no query lists the latest notes. */
export function searchInput(fields: Fields): SearchInput {
  const limit = fields.limit ?? localSearchLimits.default
  return {
    query: text(fields, 'query', queryLength),
    tag: name(fields, 'tag', queryLength),
    notebook: name(fields, 'notebook', entityFieldLimits.notebookName),
    status: oneOf(fields, 'status', noteStatuses),
    limit: integer(limit, 'limit', { min: 1, max: localSearchLimits.max }),
  }
}

export interface CreateNoteInput {
  title?: string
  body?: string
  notebook?: string
  tags?: string[]
  status?: NoteStatus
  template?: string
}

export function createNoteInput(fields: Fields): CreateNoteInput {
  return {
    title: text(fields, 'title', entityFieldLimits.title),
    body: text(fields, 'body', entityFieldLimits.body),
    notebook: name(fields, 'notebook', entityFieldLimits.notebookName),
    tags: tagList(fields, 'tags'),
    status: oneOf(fields, 'status', noteStatuses),
    template: entityId(fields, 'template'),
  }
}

export interface UpdateNoteInput {
  baseRevision: number
  title?: string
  body?: string
  status?: NoteStatus
  tags?: string[]
}

/** `base_revision` 0 is a note no server has accepted yet (created offline). */
export function updateNoteInput(fields: Fields): UpdateNoteInput {
  return {
    baseRevision: integer(required(fields.base_revision, 'base_revision'), 'base_revision', {
      min: 0,
      max: Number.MAX_SAFE_INTEGER,
    }),
    title: text(fields, 'title', entityFieldLimits.title),
    body: text(fields, 'body', entityFieldLimits.body),
    status: oneOf(fields, 'status', noteStatuses),
    tags: tagList(fields, 'tags'),
  }
}

export function appendInput(fields: Fields): { text: string } {
  return { text: required(text(fields, 'text', entityFieldLimits.body), 'text') }
}

export function statusInput(fields: Fields): { status: NoteStatus } {
  return { status: required(oneOf(fields, 'status', noteStatuses), 'status') }
}

export function createNotebookInput(fields: Fields): { name: string; parent?: string } {
  return {
    name: required(name(fields, 'name', entityFieldLimits.notebookName), 'name'),
    parent: name(fields, 'parent', entityFieldLimits.notebookName),
  }
}

export function renameNotebookInput(fields: Fields): { name: string } {
  return { name: required(name(fields, 'name', entityFieldLimits.notebookName), 'name') }
}

export function createTagInput(fields: Fields): { name: string; color?: PastelToken } {
  return {
    name: required(name(fields, 'name', entityFieldLimits.tagName), 'name'),
    color: oneOf(fields, 'color', pastelTokens),
  }
}

export interface AddAttachmentInput {
  filename: string
  /** The file, standard base64 (as `add_attachment` of the MCP server). */
  data: string
}

/** Base64 text of a file over `maxAttachmentBytes` answers 413 before it is decoded. */
function fileData(fields: Fields): string {
  const value = required(fields.data ?? undefined, 'data')
  if (typeof value !== 'string') throw invalid('data', 'not_a_string')
  if (value.length > base64Length(maxAttachmentBytes)) {
    throw new LocalApiError(413, 'attachment_too_large', { max_bytes: maxAttachmentBytes })
  }
  if (value === '' || !isBase64(value)) throw invalid('data', 'not_base64')
  return value
}

export function addAttachmentInput(fields: Fields): AddAttachmentInput {
  return {
    filename: required(name(fields, 'filename', maxAttachmentFilenameLength), 'filename'),
    data: fileData(fields),
  }
}
