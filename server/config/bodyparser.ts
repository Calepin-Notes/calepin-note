import { defineConfig } from '@adonisjs/core/bodyparser'

const bodyParserConfig = defineConfig({
  /**
   * Parse request bodies for these HTTP methods.
   * Keep this aligned with methods that receive payloads in your routes.
   */
  allowedMethods: ['POST', 'PUT', 'PATCH', 'DELETE', 'QUERY'],

  /**
   * Config for the "application/x-www-form-urlencoded"
   * content-type parser.
   */
  form: {
    /**
     * Normalize empty string values to null.
     */
    convertEmptyStringsToNull: true,

    /**
     * Content types handled by the form parser.
     */
    types: ['application/x-www-form-urlencoded'],
  },

  /**
   * Config for the JSON parser.
   */
  json: {
    /**
     * JSON bodies are kept as sent. Sync payloads carry note contents that
     * must round-trip exactly: an empty title stays '' (not null) and the
     * leading indentation or trailing newline of a body is not trimmed.
     * Validators trim the fields that need it (e-mail addresses).
     */
    convertEmptyStringsToNull: false,
    trimWhitespaces: false,

    /**
     * Every JSON route but the sync push and the MCP endpoint: see
     * `largeJsonBody`.
     */
    limit: '1mb',

    /**
     * Content types handled by the JSON parser.
     */
    types: [
      'application/json',
      'application/json-patch+json',
      'application/vnd.api+json',
      'application/csp-report',
    ],
  },

  /**
   * Config for the "multipart/form-data" content-type parser.
   * File uploads are handled by the multipart parser.
   */
  multipart: {
    /**
     * Automatically process uploaded files into the system tmp directory.
     */
    autoProcess: true,

    /**
     * Normalize empty string values to null.
     */
    convertEmptyStringsToNull: true,

    /**
     * Routes where multipart processing is handled manually.
     */
    processManually: [],

    /**
     * Maximum accepted payload size for multipart requests.
     */
    limit: '20mb',

    /**
     * Content types handled by the multipart parser.
     */
    types: ['multipart/form-data'],
  },
})

/**
 * Routes (by name) whose JSON body may reach `limit`, all others staying at
 * 1 MB. A push holds up to 100 mutations, each note body up to
 * `entityFieldLimits.body` characters; clients split their batches below
 * `maxPushBytes` (16 MB) of JSON, the margin absorbing escaping and
 * rounding. Applied by `#middleware/body_parser_middleware`.
 */
export const largeJsonBody = {
  routes: ['sync.push', 'mcp.handle'],
  limit: '20mb',
} as const

export default bodyParserConfig
