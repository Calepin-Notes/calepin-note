/**
 * Routes of the desktop app's local HTTP server (SPEC §8.10): the actions
 * of the MCP tools (SPEC §10) as a small JSON API under `/v1`.
 */

export const localApiOperations = [
  'searchNotes',
  'readNote',
  'createNote',
  'updateNote',
  'appendToNote',
  'setStatus',
  'trashNote',
  'listNotebooks',
  'createNotebook',
  'renameNotebook',
  'listTags',
  'createTag',
  'listTemplates',
  'listAttachments',
  'readAttachment',
  'addAttachment',
] as const
export type LocalApiOperation = (typeof localApiOperations)[number]

/** A request to the server, as the native side hands it over. */
export interface LocalApiRequest {
  id: number
  method: string
  path: string
  query: string
  body: string
}

/** An answer: a status and a JSON body. */
export interface LocalApiAnswer {
  status: number
  body: string
}

/** A refused request: its status, a stable code and what the script may need to fix it. */
export class LocalApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Record<string, unknown> = {}
  ) {
    super(code)
    this.name = 'LocalApiError'
  }
}

interface Route {
  path: RegExp
  methods: Partial<Record<string, LocalApiOperation>>
}

const segment = '([^/]+)'

const routes: Route[] = [
  { path: /^\/v1\/notes$/, methods: { GET: 'searchNotes', POST: 'createNote' } },
  {
    path: new RegExp(`^/v1/notes/${segment}$`),
    methods: { GET: 'readNote', PATCH: 'updateNote', DELETE: 'trashNote' },
  },
  { path: new RegExp(`^/v1/notes/${segment}/append$`), methods: { POST: 'appendToNote' } },
  { path: new RegExp(`^/v1/notes/${segment}/status$`), methods: { PUT: 'setStatus' } },
  {
    path: new RegExp(`^/v1/notes/${segment}/attachments$`),
    methods: { GET: 'listAttachments', POST: 'addAttachment' },
  },
  { path: new RegExp(`^/v1/attachments/${segment}$`), methods: { GET: 'readAttachment' } },
  { path: /^\/v1\/notebooks$/, methods: { GET: 'listNotebooks', POST: 'createNotebook' } },
  { path: new RegExp(`^/v1/notebooks/${segment}$`), methods: { PATCH: 'renameNotebook' } },
  { path: /^\/v1\/tags$/, methods: { GET: 'listTags', POST: 'createTag' } },
  { path: /^\/v1\/templates$/, methods: { GET: 'listTemplates' } },
]

/** The operation a request asks for and the id in its path (`null` when none). */
export interface LocalApiRoute {
  operation: LocalApiOperation
  id: string | null
}

function decodedId(raw: string | undefined): string | null {
  if (raw === undefined) return null
  try {
    return decodeURIComponent(raw)
  } catch {
    throw new LocalApiError(404, 'not_found')
  }
}

/**
 * The route of `method` on `path`; a path no route has gives a 404, a
 * method the path does not take a 405 (with the methods it takes).
 */
export function matchLocalApiRoute(method: string, path: string): LocalApiRoute {
  const found = routes
    .map((route) => ({ route, match: route.path.exec(path) }))
    .find(({ match }) => match !== null)
  if (!found?.match) throw new LocalApiError(404, 'not_found')
  const operation = found.route.methods[method.toUpperCase()]
  if (!operation) {
    throw new LocalApiError(405, 'method_not_allowed', { allowed: Object.keys(found.route.methods) })
  }
  return { operation, id: decodedId(found.match[1]) }
}
