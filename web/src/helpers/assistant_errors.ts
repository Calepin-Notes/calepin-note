/**
 * Failures of a call to the user's AI provider, as the interface names them
 * (each code has its translated message).
 */
export const assistantErrorCodes = [
  'unauthorized',
  'rate_limited',
  'network',
  'refused',
  'truncated',
  'empty',
  'provider',
  'unconfirmed',
] as const
export type AssistantErrorCode = (typeof assistantErrorCodes)[number]

/**
 * Key of the message of a failure under `assistant.errors`. The web
 * message of a network failure points to the desktop app, which reaches
 * the services a browser cannot: the desktop app has its own.
 */
export function assistantErrorKey(code: AssistantErrorCode, desktop: boolean): string {
  return code === 'network' && desktop ? 'networkDesktop' : code
}

export class AssistantError extends Error {
  constructor(
    readonly code: AssistantErrorCode,
    /** What the provider said, shown next to the translated message. */
    readonly detail = ''
  ) {
    super(detail || code)
    this.name = 'AssistantError'
  }
}

/** A failure as the interface shows it. */
export interface AssistantFailure {
  code: AssistantErrorCode
  detail: string
}

/** Any error of a call, as a failure to show. */
export function failureOf(error: unknown): AssistantFailure {
  return error instanceof AssistantError
    ? { code: error.code, detail: error.detail }
    : { code: 'provider', detail: '' }
}

const statusCodes: Record<number, AssistantErrorCode> = {
  401: 'unauthorized',
  403: 'unauthorized',
  429: 'rate_limited',
}

/** The failure an HTTP status of the provider stands for. */
export function statusFailure(status: number, detail = ''): AssistantError {
  // A 403 may be a region or a model the key has no right to: the provider's words tell which.
  const shown = status === 401 || status === 429 ? '' : detail.slice(0, 300)
  return new AssistantError(statusCodes[status] ?? 'provider', shown)
}

/** The message of an OpenAI-style error body (`{ error: { message } }`, in an array at Gemini), or ''. */
export function openaiErrorMessage(body: unknown): string {
  if (Array.isArray(body)) return openaiErrorMessage(body[0])
  if (typeof body !== 'object' || body === null) return ''
  const error = (body as Record<string, unknown>).error
  if (typeof error === 'string') return error
  if (typeof error !== 'object' || error === null) return ''
  const message = (error as Record<string, unknown>).message
  return typeof message === 'string' ? message : ''
}

/** The failure behind a refused answer of an OpenAI-compatible API. */
export async function openaiFailure(response: Response): Promise<AssistantError> {
  const body: unknown = await response.json().catch(() => null)
  return statusFailure(response.status, openaiErrorMessage(body))
}

export interface OpenaiStreamEvent {
  /** Piece of the reply carried by the event. */
  text: string
  /** Piece of the model's own words when it refuses. */
  refusal: string
  /** Set when the event says the reply cannot be used. */
  failure: AssistantError | null
}

const finishFailures: Record<string, AssistantErrorCode> = {
  length: 'truncated',
  content_filter: 'refused',
}

function textField(record: unknown, name: string): string {
  if (typeof record !== 'object' || record === null) return ''
  const value = (record as Record<string, unknown>)[name]
  return typeof value === 'string' ? value : ''
}

const nothing: OpenaiStreamEvent = { text: '', refusal: '', failure: null }

function parseJson(data: string): unknown {
  try {
    return JSON.parse(data)
  } catch {
    return null
  }
}

/**
 * Reads one `data` payload of a chat completion stream: the text of its
 * first choice, the words of a refusal, and whether it ends the reply badly
 * (cut short, filtered, or an error sent mid-stream). `[DONE]` and unknown payloads carry nothing.
 */
export function openaiStreamEvent(data: string): OpenaiStreamEvent {
  const body = parseJson(data)
  if (typeof body !== 'object' || body === null) return nothing
  const record = body as Record<string, unknown>
  if (record.error) return { ...nothing, failure: new AssistantError('provider', openaiErrorMessage(body)) }
  const choice = Array.isArray(record.choices) ? (record.choices[0] as unknown) : null
  if (typeof choice !== 'object' || choice === null) return nothing
  const { delta, finish_reason: finish } = choice as Record<string, unknown>
  const code = typeof finish === 'string' ? finishFailures[finish] : undefined
  return {
    text: textField(delta, 'content'),
    refusal: textField(delta, 'refusal'),
    failure: code ? new AssistantError(code) : null,
  }
}
