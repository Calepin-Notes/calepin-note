/**
 * Shared entity contracts (SPEC §5). Only the parts needed by phase 1 are
 * actually used; the synced entities are declared here so that the server and
 * the web client agree on their shape from day one.
 */

import type { AttachmentLimits } from './attachments.js'
import type { AssistantAccountSettings } from './assistant_providers.js'
import type { ThemeFamily } from './brand.js'

/** Languages of the interface, in the order the menus list them: the default one first. */
export const locales = ['en', 'fr'] as const
export type Locale = (typeof locales)[number]
/** Shown until a visitor chooses another one, whatever the browser's or the system's languages. */
export const defaultLocale: Locale = 'en'

/** Query parameter asking the app for a language: `?lang=fr` on the links of the French site. */
export const localeQueryKey = 'lang'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (locales as readonly string[]).includes(value)
}

/**
 * File of the web app manifest written in `locale`. The default language
 * keeps the name it had when it was the only one.
 */
export function manifestFileName(locale: Locale): string {
  return locale === defaultLocale ? 'manifest.webmanifest' : `manifest.${locale}.webmanifest`
}

/**
 * Plans an account can hold (`users.plan`, CHECK constraint). What each one
 * allows is in the server plan catalogue (`PlanService`, SPEC §9).
 */
export const plans = ['free', 'pro'] as const
export type Plan = (typeof plans)[number]
/** Plan of every new account, and of an account whose paid plan expired. */
export const freePlan: Plan = 'free'

/** ISO 8601 timestamp string as sent over the wire. */
export type IsoDateTime = string
/** UUID v7 string. */
export type Uuid = string

/** Fields shared by every synced entity. `user_id` is always set by the server. */
export interface SyncedEntityBase {
  id: Uuid
  user_id: Uuid
  revision: number
  sync_seq: number
  created_at: IsoDateTime
  updated_at: IsoDateTime
  deleted_at: IsoDateTime | null
}

export const noteStatuses = ['none', 'active', 'on_hold', 'completed', 'dropped'] as const
export type NoteStatus = (typeof noteStatuses)[number]

/**
 * Longest values accepted by the server for synced fields (characters).
 * A longer value is rejected as `invalid` by a push.
 */
export const entityFieldLimits = {
  notebookName: 200,
  notebookIcon: 64,
  /** Key of a gallery entry a template was copied from. */
  catalogKey: 100,
  tagName: 100,
  tagColor: 32,
  title: 1000,
  body: 5_000_000,
  /** A prompt of the user for the AI assistant. */
  promptName: 60,
  promptInstruction: 2000,
} as const

export interface Notebook extends SyncedEntityBase {
  name: string
  parent_id: Uuid | null
  position: number
  icon: string | null
  is_default: boolean
}

export interface Note extends SyncedEntityBase {
  title: string
  body: string
  status: NoteStatus
  pinned: boolean
  notebook_id: Uuid
  trashed_at: IsoDateTime | null
  agent_unread: boolean
}

export interface Tag extends SyncedEntityBase {
  name: string
  color: string
}

export interface NoteTag extends SyncedEntityBase {
  note_id: Uuid
  tag_id: Uuid
}

/** Shape of a gallery key: lowercase words joined by hyphens (`bug-report`). */
export const catalogKeyPattern = /^[a-z0-9]+(-[a-z0-9]+)*$/

export interface Template extends SyncedEntityBase {
  title: string
  body: string
  /**
   * Key of the built-in gallery entry this template was copied from
   * (SPEC §8.6), kept when the copy is edited; `null` for the user's own.
   */
  catalog_key: string | null
}

/** A prompt the user wrote for the inline AI assistant (SPEC §8.7). */
export interface AssistantPrompt extends SyncedEntityBase {
  name: string
  instruction: string
}

/** Public user profile returned by `GET /api/auth/me`. */
export interface AuthUser {
  id: Uuid
  email: string
  emailVerified: boolean
  /**
   * The operator exempts this address from e-mail verification where a
   * feature waits for it (the theme step of the first entry).
   */
  verificationExempt: boolean
  locale: Locale
  /** IANA time zone, used by the server to render templates (MCP). */
  timeZone: string
  /** Color theme chosen for the account (SPEC §8.9); `null` until one is chosen. */
  theme: ThemeFamily | null
  /** Whether the theme step of the first entry was already shown (or skipped). */
  themeStepSeen: boolean
  /**
   * Whether the first-launch assistant (SPEC §8.9) was finished or skipped.
   * It can still be opened again from the help.
   */
  onboardingCompleted: boolean
  /**
   * Last version of the app whose news the account has seen, on any device
   * (SPEC §8.9); `null` until one is recorded.
   */
  lastSeenVersion: string | null
  /** Switch of the MCP access of the account (SPEC §8.7), on by default. */
  mcpEnabled: boolean
  /**
   * Provider, models and custom address of the AI assistant (SPEC §9); `null` until they
   * are chosen, absent from the answer of an older server.
   */
  assistantSettings?: AssistantAccountSettings | null
  /** Whether two-factor authentication is on (SPEC §8.8). The secret never leaves the server. */
  twoFactorEnabled: boolean
  plan: Plan
  /** What the plan allows for images; absent from the answer of an older server. */
  attachmentLimits?: AttachmentLimits
  createdAt: IsoDateTime
}
