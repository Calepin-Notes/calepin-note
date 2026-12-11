import { v5 as uuidv5 } from 'uuid'
import {
  yamlQuote,
  type Locale,
  type Note,
  type NoteTag,
  type Notebook,
  type Tag,
  type Template,
} from '@calepin/shared'
import type { EntityWrite } from '@/db/writes'
import type {
  StarterNote,
  StarterNotebook,
  StarterPack,
  StarterTag,
  StarterTemplate,
} from '@/onboarding/starter_content'
import { buildNote, buildNoteTag, buildNotebook, buildTag, buildTemplate } from './entities'
import { nextChildPosition, sameName } from './notebook_tree'
import { findTagByName } from './tags'

/**
 * Starter content of the first-launch assistant (SPEC §8.6, §8.9), planned
 * as plain writes for the central local write path.
 *
 * Safe to apply twice, on one device or on two (issue #38): every item has
 * a deterministic identifier (UUID v5 of its key, in the namespace of the
 * user's id), so two devices finishing the assistant offline write the same
 * rows and the sync merges them instead of adding a second "Features"
 * notebook. Before creating, an item already there is reused: by that
 * identifier, then by name (a notebook of the same name at the same place,
 * a tag or a template of the same name, a note of the same title in the
 * same notebook). An item the user deleted for good is created again under
 * a fresh identifier: its old one stays a deleted row.
 */
export type StarterEntity = 'notebooks' | 'tags' | 'templates' | 'notes' | 'note_tags'

/** Values of the tokens of the starter content. */
export interface StarterTokens {
  year: string
  project: string
}

const tokenPattern = /"%(YEAR|PROJECT)%"|%(YEAR|PROJECT)%/g

/** Form of a token value inside a key: case and outer spaces do not count. */
function keyPart(value: string): string {
  return value.normalize('NFC').trim().toLowerCase()
}

/**
 * Replaces `%YEAR%` and `%PROJECT%`. A token written between double quotes
 * (a YAML front matter value) becomes a quoted YAML scalar, so that a
 * project name holding a quote keeps the template readable.
 */
export function fillStarterText(text: string, tokens: StarterTokens): string {
  const values: Record<string, string> = { YEAR: tokens.year, PROJECT: tokens.project }
  return text.replace(tokenPattern, (match, quoted: string | undefined, bare: string | undefined) => {
    const name = quoted ?? bare ?? ''
    const value = values[name] ?? ''
    return match.startsWith('"') ? yamlQuote(value) : value
  })
}

function fillNotebook(notebook: StarterNotebook, tokens: StarterTokens): StarterNotebook {
  return {
    ...notebook,
    key: fillStarterText(notebook.key, { year: tokens.year, project: keyPart(tokens.project) }),
    name: fillStarterText(notebook.name, tokens),
    children: notebook.children?.map((child) => fillNotebook(child, tokens)),
  }
}

/** A pack with its tokens replaced, in names, titles, bodies and notebook keys. */
export function fillStarterPack(pack: StarterPack, tokens: StarterTokens): StarterPack {
  const fillText = <T extends StarterTemplate | StarterNote>(item: T): T => ({
    ...item,
    title: fillStarterText(item.title, tokens),
    body: fillStarterText(item.body, tokens),
  })
  return {
    ...pack,
    notebooks: pack.notebooks.map((notebook) => fillNotebook(notebook, tokens)),
    templates: pack.templates.map(fillText),
    notes: pack.notes.map(fillText),
  }
}

/** Deterministic identifier of a starter item of a user (UUID v5). */
export function starterId(userId: string, key: string): string {
  return uuidv5(key, userId)
}

interface FlatNotebook {
  /** Path of keys from the top of the pack (`product/features`). */
  path: string
  parentPath: string | null
  notebook: StarterNotebook
}

function flattenNotebooks(notebooks: readonly StarterNotebook[], parentPath: string | null): FlatNotebook[] {
  return notebooks.flatMap((notebook) => {
    const path = parentPath === null ? notebook.key : `${parentPath}/${notebook.key}`
    return [{ path, parentPath, notebook }, ...flattenNotebooks(notebook.children ?? [], path)]
  })
}

/** What the plan is made from: stored rows are read in the writing transaction. */
export interface StarterPlanInput {
  userId: string
  locale: Locale
  now: string
  newId: () => string
  /** Packs to create, tokens already replaced. */
  packs: readonly StarterPack[]
  /** Live rows of the local database. */
  existing: {
    notebooks: readonly Notebook[]
    tags: readonly Tag[]
    templates: readonly Template[]
    notes: readonly Pick<Note, 'id' | 'title' | 'notebook_id'>[]
  }
  /** Identifiers of rows deleted for good (never written again). */
  deletedIds: ReadonlySet<string>
  /** Where a note without a notebook of its own goes; `null`: it is left out. */
  defaultNotebookId: string | null
}

interface PlanContext {
  input: StarterPlanInput
  pack: StarterPack
}

/** What an identifier derives from, besides the kind and key of the item. */
interface IdScope {
  input: Pick<StarterPlanInput, 'userId' | 'locale'>
  pack: Pick<StarterPack, 'id'>
}

function itemKey({ input, pack }: IdScope, kind: StarterEntity, key: string): string {
  return `${input.locale}/${pack.id}/${kind}/${key}`
}

function deterministicId(context: IdScope, kind: StarterEntity, key: string): string {
  return starterId(context.input.userId, itemKey(context, kind, key))
}

/** Context of a new row: its deterministic id unless a deleted row holds it. */
function entityContext({ input }: PlanContext, id: string) {
  return { userId: input.userId, id: input.deletedIds.has(id) ? input.newId() : id, now: input.now }
}

/** Every identifier the plan may write, to look deleted rows up before planning. */
export function starterCandidateIds(
  input: Pick<StarterPlanInput, 'userId' | 'locale' | 'packs'>
): Record<StarterEntity, string[]> {
  const contexts = input.packs.map((pack) => ({ input, pack }))
  const ids = (kind: StarterEntity, keys: (pack: StarterPack) => string[]) =>
    contexts.flatMap((context) => keys(context.pack).map((key) => deterministicId(context, kind, key)))
  return {
    notebooks: ids('notebooks', (pack) => flattenNotebooks(pack.notebooks, null).map((flat) => flat.path)),
    tags: ids('tags', (pack) => pack.tags.map((tag) => tag.key)),
    templates: ids('templates', (pack) => pack.templates.map((template) => template.key)),
    notes: ids('notes', (pack) => pack.notes.map((note) => note.key)),
    note_tags: ids('note_tags', (pack) =>
      pack.notes.flatMap((note) => note.tags.map((tag) => `${note.key}/${tag}`))
    ),
  }
}

interface Placed<T> {
  /** Existing rows and the ones the plan creates. */
  all: T[]
  created: T[]
  /** Row id of each item, by `<pack id>/<key>`. */
  ids: Map<string, string>
}

function emptyPlaced<T>(existing: readonly T[]): Placed<T> {
  return { all: [...existing], created: [], ids: new Map() }
}

function reused<T>(placed: Placed<T>, ref: string, id: string): Placed<T> {
  return { ...placed, ids: new Map([...placed.ids, [ref, id]]) }
}

function added<T extends { id: string }>(placed: Placed<T>, ref: string, record: T): Placed<T> {
  return {
    all: [...placed.all, record],
    created: [...placed.created, record],
    ids: new Map([...placed.ids, [ref, record.id]]),
  }
}

function packRef(pack: StarterPack, key: string): string {
  return `${pack.id}/${key}`
}

function placeNotebook(placed: Placed<Notebook>, context: PlanContext, flat: FlatNotebook): Placed<Notebook> {
  const ref = packRef(context.pack, flat.path)
  const parentId =
    flat.parentPath === null ? null : (placed.ids.get(packRef(context.pack, flat.parentPath)) ?? null)
  const id = deterministicId(context, 'notebooks', flat.path)
  const found =
    placed.all.find((item) => item.id === id) ??
    placed.all.find((item) => item.parent_id === parentId && sameName(item, flat.notebook.name))
  if (found) return reused(placed, ref, found.id)
  const position = nextChildPosition(placed.all, parentId)
  const { name, icon } = flat.notebook
  return added(placed, ref, buildNotebook(entityContext(context, id), { name, parentId, position, icon }))
}

function placeTag(placed: Placed<Tag>, context: PlanContext, tag: StarterTag): Placed<Tag> {
  const ref = packRef(context.pack, tag.key)
  const id = deterministicId(context, 'tags', tag.key)
  const found = placed.all.find((item) => item.id === id) ?? findTagByName(placed.all, tag.name)
  if (found) return reused(placed, ref, found.id)
  return added(placed, ref, buildTag(entityContext(context, id), tag.name, tag.color))
}

function sameTitle(left: string, right: string): boolean {
  return keyPart(left) === keyPart(right)
}

function placeTemplate(
  placed: Placed<Template>,
  context: PlanContext,
  template: StarterTemplate
): Placed<Template> {
  const ref = packRef(context.pack, template.key)
  const id = deterministicId(context, 'templates', template.key)
  const found = placed.all.find((item) => item.id === id || sameTitle(item.title, template.title))
  if (found) return reused(placed, ref, found.id)
  return added(placed, ref, buildTemplate(entityContext(context, id), template))
}

interface PlacedNotes {
  notes: Note[]
  links: NoteTag[]
}

interface NoteTargets {
  notebooks: Placed<Notebook>
  tags: Placed<Tag>
}

function noteLinks(context: PlanContext, note: StarterNote, noteId: string, tags: Placed<Tag>): NoteTag[] {
  return note.tags.flatMap((tagKey) => {
    const tagId = tags.ids.get(packRef(context.pack, tagKey))
    if (!tagId) return []
    const id = deterministicId(context, 'note_tags', `${note.key}/${tagKey}`)
    return [buildNoteTag(entityContext(context, id), noteId, tagId)]
  })
}

function placeNote(
  placed: PlacedNotes,
  context: PlanContext,
  note: StarterNote,
  targets: NoteTargets
): PlacedNotes {
  const notebookId =
    note.notebook === null
      ? context.input.defaultNotebookId
      : (targets.notebooks.ids.get(packRef(context.pack, note.notebook)) ?? null)
  if (notebookId === null) return placed
  const id = deterministicId(context, 'notes', note.key)
  const known = [...context.input.existing.notes, ...placed.notes]
  const exists = known.some(
    (item) => item.id === id || (item.notebook_id === notebookId && sameTitle(item.title, note.title))
  )
  if (exists) return placed
  const record = buildNote(entityContext(context, id), { notebookId, title: note.title, body: note.body })
  return {
    notes: [...placed.notes, record],
    links: [...placed.links, ...noteLinks(context, note, record.id, targets.tags)],
  }
}

/** Each item of the packs with the context of its pack. */
function eachItem<T>(
  input: StarterPlanInput,
  items: (pack: StarterPack) => readonly T[]
): [PlanContext, T][] {
  return input.packs.flatMap((pack) => items(pack).map((item): [PlanContext, T] => [{ input, pack }, item]))
}

/**
 * Writes creating what the packs describe and the user does not have yet;
 * empty when everything is there (applied a second time).
 */
export function planStarterContent(input: StarterPlanInput): EntityWrite[] {
  const notebooks = eachItem(input, (pack) => flattenNotebooks(pack.notebooks, null)).reduce(
    (placed, [context, flat]) => placeNotebook(placed, context, flat),
    emptyPlaced(input.existing.notebooks)
  )
  const tags = eachItem(input, (pack) => pack.tags).reduce(
    (placed, [context, tag]) => placeTag(placed, context, tag),
    emptyPlaced(input.existing.tags)
  )
  const templates = eachItem(input, (pack) => pack.templates).reduce(
    (placed, [context, template]) => placeTemplate(placed, context, template),
    emptyPlaced(input.existing.templates)
  )
  const { notes, links } = eachItem(input, (pack) => pack.notes).reduce<PlacedNotes>(
    (placed, [context, note]) => placeNote(placed, context, note, { notebooks, tags }),
    { notes: [], links: [] }
  )
  return [
    ...notebooks.created.map((record) => ({ entity: 'notebooks' as const, record })),
    ...tags.created.map((record) => ({ entity: 'tags' as const, record })),
    ...templates.created.map((record) => ({ entity: 'templates' as const, record })),
    ...notes.map((record) => ({ entity: 'notes' as const, record })),
    ...links.map((record) => ({ entity: 'note_tags' as const, record })),
  ]
}
