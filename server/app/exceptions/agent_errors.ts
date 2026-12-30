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
 * A write that would store a field longer than the apps accept: after an
 * append, or from a template's front matter. Nothing is written.
 */
export class FieldTooLongError extends DomainException {
  constructor(
    readonly field: string,
    readonly limit: number,
    source: 'result' | 'template' = 'result'
  ) {
    const reason =
      source === 'template'
        ? `The template sets a ${field} longer than ${limit} characters: pass your own ${field}.`
        : `The resulting ${field} would be longer than ${limit} characters.`
    super(`${reason} Nothing was written.`, { status: 422, code: agentErrorCodes.fieldTooLong })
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

/**
 * The token of the call was revoked after the request was authenticated:
 * nothing is written, the agent must get a new token.
 */
export class AgentTokenRevokedError extends DomainException {
  constructor() {
    super('This token was revoked while the call was running. Nothing was written.', {
      status: 401,
      code: agentErrorCodes.tokenRevoked,
    })
  }
}

/**
 * The account turned its MCP access off (SPEC §8.7): every call is refused,
 * the tokens are kept and work again once it is back on.
 */
export class McpDisabledError extends DomainException {
  constructor() {
    super(
      'MCP access is turned off for this account. Its owner can turn it on again in Settings > AI and agents; this token will then work as before.',
      { status: 403, code: agentErrorCodes.mcpDisabled }
    )
  }
}
