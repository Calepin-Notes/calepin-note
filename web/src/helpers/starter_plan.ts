import { v5 as uuidv5 } from 'uuid'
import {
  locales,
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
  StarterPackId,
  StarterTag,
} from '@/onboarding/starter_content'
import type { CatalogTemplate, CatalogTheme } from '@/templates_catalog/catalog'
import { buildNote, buildNoteTag, buildNotebook, buildTag, buildTemplate, touch } from './entities'
import { cleanNotebookName } from './field_limits'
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
 * notebook. The key holds no language: a French and an English device get
 * one set, in the language of the last one to sync. Only the notes keep
 * theirs, as two texts under one identifier would end in a conflict copy;
 * a note already there in another language is still reused.
 *
 * Before creating, an item already there is reused: by that identifier, then
 * by name (a notebook of the same name at the same place, a tag or a
 * template of the same name, a note of the same title in the same notebook). A gallery template the user has not edited gets the
 * notebook of its structure; anything else is left as it is. An item the user deleted for good is created again under
 * a fresh identifier: its old one stays a deleted row.
 */
export type StarterEntity = 'notebooks' | 'tags' | 'templates' | 'notes' | 'note_tags'

/** Values of the tokens of the starter content. */
export interface StarterTokens {
  year: string
  project: string
  /**
   * What the keys hold for the project instead of its name: empty when the
   * user typed none, as the proposed name changes with the language.
   */
  projectKey?: string
}

/** The tokens of today, for the project name typed (maybe none). */
export function starterTokens(
  projectName: string,
  defaultProjectName: string,
  year = new Date().getFullYear()
): StarterTokens {
  const typed = cleanNotebookName(projectName)
  return { year: String(year), project: typed || defaultProjectName, projectKey: typed }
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

/** Replaces the tokens of a notebook key, or of a path of keys. */
function fillKey(key: string, tokens: StarterTokens): string {
  return fillStarterText(key, { year: tokens.year, project: keyPart(tokens.projectKey ?? tokens.project) })
}

function fillNotebook(notebook: StarterNotebook, tokens: StarterTokens): StarterNotebook {
  return {
    ...notebook,
    key: fillKey(notebook.key, tokens),
    name: fillStarterText(notebook.name, tokens),
    children: notebook.children?.map((child) => fillNotebook(child, tokens)),
  }
}

/** What the user gets of a gallery entry: `key` becomes the template's `catalog_key`. */
export interface StarterTemplate extends Pick<CatalogTemplate, 'key' | 'title' | 'body'> {
  /** The gallery's own body, when `body` adds a notebook to it. */
  unfiledBody?: string
}

/** Identifier of the pack made of the gallery themes picked in the assistant. */
export const galleryPackId = 'gallery'

/** A pack ready to be created: tokens replaced, templates taken from the gallery. */
export interface FilledStarterPack extends Omit<StarterPack, 'id' | 'templates'> {
  id: StarterPackId | typeof galleryPackId
  templates: readonly StarterTemplate[]
}

/** A template body whose front matter names the notebook its notes go to. */
export function withTemplateNotebook(body: string, names: readonly string[]): string {
  const line = `notebook: [${names.map(yamlQuote).join(', ')}]`
  const frontMatter = /^---\n[\s\S]*?\n(?=---(?:\n|$))/.exec(body)?.[0]
  if (frontMatter === undefined) return `---\n${line}\n---\n\n${body}`
  return `${frontMatter}${line}\n${body.slice(frontMatter.length)}`
}

/**
 * A pack with its tokens replaced (names, titles, bodies and notebook keys)
 * and its templates taken from `catalog`, the gallery in the same language,
 * filed in the pack's notebooks.
 */
export function fillStarterPack(
  pack: StarterPack,
  tokens: StarterTokens,
  catalog: readonly CatalogTemplate[]
): FilledStarterPack {
  const notebooks = pack.notebooks.map((notebook) => fillNotebook(notebook, tokens))
  const namesByPath = new Map(flattenNotebooks(notebooks, null).map((flat) => [flat.path, flat.names]))
  return {
    ...pack,
    notebooks,
    templates: pack.templates.flatMap(({ key, notebook }) => {
      const entry = catalog.find((item) => item.key === key)
      if (!entry) return []
      const names = notebook === null ? undefined : namesByPath.get(fillKey(notebook, tokens))
      const { title, body } = entry
      if (!names) return [{ key, title, body }]
      return [{ key, title, body: withTemplateNotebook(body, names), unfiledBody: body }]
    }),
    notes: pack.notes.map((note) => ({
      ...note,
      title: fillStarterText(note.title, tokens),
      body: fillStarterText(note.body, tokens),
    })),
  }
}

/** The gallery entries of some themes, as a pack: templates only, filed in no notebook. */
export function galleryPack(
  catalog: readonly CatalogTemplate[],
  themes: readonly CatalogTheme[]
): FilledStarterPack {
  return {
    id: galleryPackId,
    notebooks: [],
    tags: [],
    templates: catalog.filter((entry) => themes.includes(entry.theme)),
    notes: [],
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
  /** Names from the top of the pack, as a template front matter writes them. */
  names: readonly string[]
  notebook: StarterNotebook
}

function flattenNotebooks(
  notebooks: readonly StarterNotebook[],
  parent: Pick<FlatNotebook, 'path' | 'names'> | null
): FlatNotebook[] {
  return notebooks.flatMap((notebook) => {
    const path = parent === null ? notebook.key : `${parent.path}/${notebook.key}`
    const flat = {
      path,
      parentPath: parent?.path ?? null,
      names: [...(parent?.names ?? []), notebook.name],
      notebook,
    }
    return [flat, ...flattenNotebooks(notebook.children ?? [], flat)]
  })
}

/** Notebook names with those above them ("Product › Bugs"), parents first. */
export function notebookPaths(notebooks: readonly StarterNotebook[]): string[] {
  return flattenNotebooks(notebooks, null).map(({ names }) => names.join(' › '))
}

/** What the plan is made from: stored rows are read in the writing transaction. */
export interface StarterPlanInput {
  userId: string
  locale: Locale
  now: string
  newId: () => string
  /** Packs to create, in order: the gallery one last, it adds what the others did not. */
  packs: readonly FilledStarterPack[]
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
  pack: FilledStarterPack
}

/** What an identifier derives from, besides the kind and key of the item. */
interface IdScope {
  input: Pick<StarterPlanInput, 'userId' | 'locale'>
  pack: Pick<FilledStarterPack, 'id'>
}

/** Entities whose identifier depends on the language (see the top of the file). */
const translatedEntities: readonly StarterEntity[] = ['notes', 'note_tags']

function itemKey({ input, pack }: IdScope, kind: StarterEntity, key: string): string {
  const languageFree = `${pack.id}/${kind}/${key}`
  return translatedEntities.includes(kind) ? `${input.locale}/${languageFree}` : languageFree
}

function deterministicId(context: IdScope, kind: StarterEntity, key: string): string {
  return starterId(context.input.userId, itemKey(context, kind, key))
}

/**
 * Every identifier an item may already have: its own, and the ones derived
 * with a language (another language's note, anything created before the
 * identifiers were language-free).
 */
function knownIds(context: IdScope, kind: StarterEntity, key: string): ReadonlySet<string> {
  const translated = locales.map((locale) =>
    starterId(context.input.userId, `${locale}/${context.pack.id}/${kind}/${key}`)
  )
  return new Set([deterministicId(context, kind, key), ...translated])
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
  const ids = (kind: StarterEntity, keys: (pack: FilledStarterPack) => string[]) =>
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
  /** Existing rows and the ones the plan creates, as they will be stored. */
  all: T[]
  /** Rows the plan creates or changes. */
  written: T[]
  /** Row id of each item, by `<pack id>/<key>`. */
  ids: Map<string, string>
}

function emptyPlaced<T>(existing: readonly T[]): Placed<T> {
  return { all: [...existing], written: [], ids: new Map() }
}

function reused<T>(placed: Placed<T>, ref: string, id: string): Placed<T> {
  return { ...placed, ids: new Map([...placed.ids, [ref, id]]) }
}

function added<T extends { id: string }>(placed: Placed<T>, ref: string, record: T): Placed<T> {
  return {
    all: [...placed.all, record],
    written: [...placed.written, record],
    ids: new Map([...placed.ids, [ref, record.id]]),
  }
}

function packRef(pack: FilledStarterPack, key: string): string {
  return `${pack.id}/${key}`
}

function placeNotebook(placed: Placed<Notebook>, context: PlanContext, flat: FlatNotebook): Placed<Notebook> {
  const ref = packRef(context.pack, flat.path)
  const parentId =
    flat.parentPath === null ? null : (placed.ids.get(packRef(context.pack, flat.parentPath)) ?? null)
  const id = deterministicId(context, 'notebooks', flat.path)
  const known = knownIds(context, 'notebooks', flat.path)
  const found =
    placed.all.find((item) => known.has(item.id)) ??
    placed.all.find((item) => item.parent_id === parentId && sameName(item, flat.notebook.name))
  if (found) return reused(placed, ref, found.id)
  const position = nextChildPosition(placed.all, parentId)
  const { name, icon } = flat.notebook
  return added(placed, ref, buildNotebook(entityContext(context, id), { name, parentId, position, icon }))
}

function placeTag(placed: Placed<Tag>, context: PlanContext, tag: StarterTag): Placed<Tag> {
  const ref = packRef(context.pack, tag.key)
  const id = deterministicId(context, 'tags', tag.key)
  const known = knownIds(context, 'tags', tag.key)
  const found = placed.all.find((item) => known.has(item.id)) ?? findTagByName(placed.all, tag.name)
  if (found) return reused(placed, ref, found.id)
  return added(placed, ref, buildTag(entityContext(context, id), tag.name, tag.color))
}

function changed<T extends { id: string }>(placed: Placed<T>, ref: string, record: T): Placed<T> {
  return {
    all: placed.all.map((item) => (item.id === record.id ? record : item)),
    written: [...placed.written, record],
    ids: new Map([...placed.ids, [ref, record.id]]),
  }
}

/** Whether `item` is a copy of the gallery entry the user has not edited, filed in no notebook. */
function isUnfiledCopy(item: Template, template: StarterTemplate): boolean {
  return (
    item.catalog_key === template.key && item.title === template.title && item.body === template.unfiledBody
  )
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
  // A gallery theme adds nothing the gallery already shows as "Added", even renamed.
  const isCopy = (item: Template) => context.pack.id === galleryPackId && item.catalog_key === template.key
  const known = knownIds(context, 'templates', template.key)
  const found = placed.all.find(
    (item) => known.has(item.id) || sameTitle(item.title, template.title) || isCopy(item)
  )
  const { title, body, key: catalogKey } = template
  // Added by a gallery theme before its structure: filed in the notebook of the structure.
  if (found && isUnfiledCopy(found, template)) {
    return changed(placed, ref, touch(found, { body }, context.input.now))
  }
  if (found) return reused(placed, ref, found.id)
  return added(placed, ref, buildTemplate(entityContext(context, id), { title, body, catalogKey }))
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
  const known = knownIds(context, 'notes', note.key)
  const exists = [...context.input.existing.notes, ...placed.notes].some(
    (item) => known.has(item.id) || (item.notebook_id === notebookId && sameTitle(item.title, note.title))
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
  items: (pack: FilledStarterPack) => readonly T[]
): [PlanContext, T][] {
  return input.packs.flatMap((pack) => items(pack).map((item): [PlanContext, T] => [{ input, pack }, item]))
}

/**
 * Writes creating what the packs describe and the user does not have yet,
 * and filing the untouched gallery templates a structure brings; empty when everything is there (applied a second time).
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
    ...notebooks.written.map((record) => ({ entity: 'notebooks' as const, record })),
    ...tags.written.map((record) => ({ entity: 'tags' as const, record })),
    ...templates.written.map((record) => ({ entity: 'templates' as const, record })),
    ...notes.map((record) => ({ entity: 'notes' as const, record })),
    ...links.map((record) => ({ entity: 'note_tags' as const, record })),
  ]
}
