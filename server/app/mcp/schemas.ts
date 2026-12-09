import * as z from 'zod/v4'
import { entityFieldLimits, noteStatuses, pastelTokens } from '@calepin/shared'
import { hasNulCharacter } from '#helpers/text'
import { maxSearchLimit } from '#constants/search'

/**
 * Argument schemas of the MCP tools. PostgreSQL text cannot hold NUL:
 * every string refuses it before reaching the database.
 */
export const text = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !hasNulCharacter(value), 'must not contain NUL characters')

export const name = (max: number) =>
  text(max).refine((value) => value.trim() !== '', 'must not be empty')

export const entityId = (what: string) => z.uuid().describe(`Id of the ${what}`)

export const status = z.enum(noteStatuses)
export const color = z.enum(pastelTokens)

export const notebookReference = name(entityFieldLimits.notebookName).describe(
  'Notebook id, or its exact name (case-insensitive)'
)

export const tagNames = z
  .array(name(entityFieldLimits.tagName))
  .max(100)
  .describe('Tag names; missing tags are created')

export const noteTitle = text(entityFieldLimits.title)
export const noteBody = text(entityFieldLimits.body).describe('Markdown')

export const searchLimit = z.number().int().min(1).max(maxSearchLimit)
