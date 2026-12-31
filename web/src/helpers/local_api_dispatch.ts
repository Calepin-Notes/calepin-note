import type { NoteStatus } from '@calepin/shared'
import type { PastelToken } from '@calepin/shared/brand'
import {
  addAttachmentInput,
  appendInput,
  createNoteInput,
  createNotebookInput,
  createTagInput,
  isEntityId,
  parseBody,
  parseQuery,
  renameNotebookInput,
  searchInput,
  statusInput,
  updateNoteInput,
  type AddAttachmentInput,
  type CreateNoteInput,
  type SearchInput,
  type UpdateNoteInput,
} from './local_api_input'
import {
  LocalApiError,
  matchLocalApiRoute,
  type LocalApiAnswer,
  type LocalApiOperation,
  type LocalApiRequest,
} from './local_api_routes'

/** What the routes do: the local data stores (`local_api_notes`, `local_api_library`). */
export interface LocalApiOperations {
  searchNotes(input: SearchInput): Promise<unknown>
  readNote(id: string): Promise<unknown>
  createNote(input: CreateNoteInput): Promise<unknown>
  updateNote(id: string, input: UpdateNoteInput): Promise<unknown>
  appendToNote(id: string, text: string): Promise<unknown>
  setStatus(id: string, status: NoteStatus): Promise<unknown>
  trashNote(id: string): Promise<unknown>
  listNotebooks(): unknown
  createNotebook(input: { name: string; parent?: string }): Promise<unknown>
  renameNotebook(id: string, name: string): Promise<unknown>
  listTags(): unknown
  createTag(input: { name: string; color?: PastelToken }): Promise<unknown>
  listTemplates(): unknown
  listAttachments(noteId: string): Promise<unknown>
  readAttachment(id: string): Promise<unknown>
  /** Largest image the plan of the account accepts, in bytes. */
  maxAttachmentBytes(): number
  /** Answers `{ created, attachment }`: false when the note already held this file. */
  addAttachment(noteId: string, input: AddAttachmentInput): Promise<{ created: boolean; attachment: unknown }>
}

/** A result whose status depends on what the operation did (not only on the operation). */
class Answered {
  constructor(
    readonly status: number,
    readonly value: unknown
  ) {}
}

interface Call {
  operations: LocalApiOperations
  id: string
  request: LocalApiRequest
}

const body = (call: Call) => parseBody(call.request.body)

/** How each operation reads its request. */
const runners: Record<LocalApiOperation, (call: Call) => unknown> = {
  searchNotes: (call) => call.operations.searchNotes(searchInput(parseQuery(call.request.query))),
  readNote: (call) => call.operations.readNote(call.id),
  createNote: (call) => call.operations.createNote(createNoteInput(body(call))),
  updateNote: (call) => call.operations.updateNote(call.id, updateNoteInput(body(call))),
  appendToNote: (call) => call.operations.appendToNote(call.id, appendInput(body(call)).text),
  setStatus: (call) => call.operations.setStatus(call.id, statusInput(body(call)).status),
  trashNote: (call) => call.operations.trashNote(call.id),
  listNotebooks: (call) => call.operations.listNotebooks(),
  createNotebook: (call) => call.operations.createNotebook(createNotebookInput(body(call))),
  renameNotebook: (call) => call.operations.renameNotebook(call.id, renameNotebookInput(body(call)).name),
  listTags: (call) => call.operations.listTags(),
  createTag: (call) => call.operations.createTag(createTagInput(body(call))),
  listTemplates: (call) => call.operations.listTemplates(),
  listAttachments: (call) => call.operations.listAttachments(call.id),
  readAttachment: (call) => call.operations.readAttachment(call.id),
  addAttachment: async (call) => {
    const { created, attachment } = await call.operations.addAttachment(
      call.id,
      addAttachmentInput(body(call), call.operations.maxAttachmentBytes())
    )
    // Sending the same file again stores nothing: 200, not 201.
    return new Answered(created ? 201 : 200, attachment)
  },
}

/** Operations answering 201 Created. */
const creating = new Set<LocalApiOperation>(['createNote', 'createNotebook', 'createTag'])

/** Body of a refusal: `{"error":{"code":…, …details}}`. */
export function errorAnswer(error: unknown): LocalApiAnswer {
  if (error instanceof LocalApiError) {
    return { status: error.status, body: JSON.stringify({ error: { code: error.code, ...error.details } }) }
  }
  return { status: 500, body: JSON.stringify({ error: { code: 'internal_error' } }) }
}

/**
 * Answers a request of the local HTTP server: its route, its checked
 * input, the operation's result as JSON. An id that is not a UUID names
 * nothing (404).
 */
export async function answerLocalApiRequest(
  request: LocalApiRequest,
  operations: LocalApiOperations
): Promise<LocalApiAnswer> {
  try {
    const route = matchLocalApiRoute(request.method, request.path)
    if (route.id !== null && !isEntityId(route.id)) throw new LocalApiError(404, 'not_found')
    const result = await runners[route.operation]({ operations, id: route.id ?? '', request })
    if (result instanceof Answered) return { status: result.status, body: JSON.stringify(result.value) }
    return { status: creating.has(route.operation) ? 201 : 200, body: JSON.stringify(result) }
  } catch (error) {
    return errorAnswer(error)
  }
}
