import DomainException from '#exceptions/domain_exception'
import { agentErrorCodes } from '#constants/agents'

/**
 * Errors of the MCP tools. Their message is what the agent reads: it says
 * how to recover. A notebook or note of another user is reported exactly
 * like a missing one.
 */
export class NotebookNotFoundError extends DomainException {
  constructor(reference: string) {
    super(`No notebook matches "${reference}". Call list_notebooks to see the available ones.`, {
      status: 404,
      code: agentErrorCodes.notebookNotFound,
    })
  }
}

export class AmbiguousNotebookError extends DomainException {
  constructor(name: string, ids: readonly string[]) {
    super(`Several notebooks are named "${name}": pass one of these ids: ${ids.join(', ')}.`, {
      status: 409,
      code: agentErrorCodes.notebookAmbiguous,
    })
  }
}

export class NoNotebookError extends DomainException {
  constructor() {
    super('This account has no notebook yet. Create one with create_notebook first.', {
      status: 409,
      code: agentErrorCodes.noNotebook,
    })
  }
}

export class TemplateNotFoundError extends DomainException {
  constructor() {
    super('Template not found. Call list_templates to see the available ones.', {
      status: 404,
      code: agentErrorCodes.templateNotFound,
    })
  }
}

export class TagNameTakenError extends DomainException {
  constructor(name: string) {
    super(`A tag named "${name}" already exists.`, {
      status: 409,
      code: agentErrorCodes.tagNameTaken,
    })
  }
}

/**
 * `update_note` with a `base_revision` that is no longer the note's: the
 * agent must read the current version (carried here) and redo its change.
 */
export class StaleNoteRevisionError extends DomainException {
  constructor(
    readonly currentRevision: number,
    readonly current: unknown
  ) {
    super(
      `The note changed since the revision your edit is based on (current revision: ${currentRevision}). Nothing was written: apply your change to the current version below and retry with base_revision ${currentRevision}.`,
      { status: 409, code: agentErrorCodes.staleRevision }
    )
  }
}
