import { describe, expect, test } from 'vitest'
import {
  entityFieldLimits,
  parseTemplate,
  type Note,
  type Notebook,
  type Tag,
  type Template,
} from '@calepin/shared'
import { validate, version } from 'uuid'
import type { EntityRecords, EntityWrite } from '@/db/writes'
import { agentPlanningId, starterContent, type StarterPackId } from '@/onboarding/starter_content'
import { templateCatalog } from '@/templates_catalog/catalog'
import { buildNote, buildNotebook, buildTag, buildTemplate } from './entities'
import {
  fillStarterPack,
  fillStarterText,
  galleryPack,
  notebookPaths,
  planStarterContent,
  starterCandidateIds,
  starterId,
  starterTokens,
  withTemplateNotebook,
  type FilledStarterPack,
  type StarterPlanInput,
} from './starter_plan'

const userId = '0190c0de-0000-7000-8000-000000000001'
const otherUserId = '0190c0de-0000-7000-8000-000000000002'
const now = '2026-12-11T10:00:00.000Z'
const tokens = { year: '2026', project: 'My website' }

function packs(
  locale: 'fr' | 'en',
  ids: readonly StarterPackId[],
  project = tokens.project
): FilledStarterPack[] {
  return ids.map((id) =>
    fillStarterPack(starterContent[locale].packs[id], { ...tokens, project }, templateCatalog[locale])
  )
}

function input(overrides: Partial<StarterPlanInput> = {}): StarterPlanInput {
  let fresh = 0
  return {
    userId,
    locale: 'en',
    now,
    newId: () => `fresh-${++fresh}`,
    packs: packs('en', ['product']),
    existing: { notebooks: [], tags: [], templates: [], notes: [] },
    deletedIds: new Set(),
    defaultNotebookId: 'inbox',
    ...overrides,
  }
}

function records<E extends EntityWrite['entity']>(
  writes: readonly EntityWrite[],
  entity: E
): EntityRecords[E][] {
  return writes.filter((write) => write.entity === entity).map((write) => write.record as EntityRecords[E])
}

/** The local rows once the writes are stored. */
function after(base: StarterPlanInput, writes: readonly EntityWrite[]): StarterPlanInput['existing'] {
  return {
    notebooks: [...base.existing.notebooks, ...records(writes, 'notebooks')],
    tags: [...base.existing.tags, ...records(writes, 'tags')],
    templates: [...base.existing.templates, ...records(writes, 'templates')],
    notes: [...base.existing.notes, ...records(writes, 'notes')],
  }
}

describe('tokens', () => {
  test('replaces the year and the project name', () => {
    expect(fillStarterText('%PROJECT% %YEAR%', tokens)).toBe('My website 2026')
  })

  test('writes a quoted token as a YAML scalar', () => {
    expect(fillStarterText('notebook: ["%PROJECT%"]', { year: '2026', project: 'Say "hi"' })).toBe(
      'notebook: ["Say \\"hi\\""]'
    )
  })

  test('keeps a lone double quote next to a token', () => {
    expect(fillStarterText('He said "%PROJECT%', tokens)).toBe('He said "My website')
    expect(fillStarterText('%YEAR%" is the year', tokens)).toBe('2026" is the year')
  })

  test('fills names, titles, bodies and notebook keys of a pack', () => {
    const [journal] = packs('en', ['journal'])
    const [project] = packs('en', ['agent-project'], '  My Site ')

    expect(journal?.notebooks[0]?.children?.[0]?.name).toBe('2026')
    expect(project?.notebooks[0]?.name).toBe('  My Site ')
    expect(JSON.stringify([journal, project])).not.toMatch(/%[A-Z]+%/)
  })
})

describe('tokens of today', () => {
  test('take the project name typed, cleaned, for the name and the keys', () => {
    expect(starterTokens('  Blog ', 'My website', 2026)).toEqual({
      year: '2026',
      project: 'Blog',
      projectKey: 'Blog',
    })
    expect(starterTokens('a'.repeat(250), 'x').project).toHaveLength(entityFieldLimits.notebookName)
  })

  test('fall back to the proposed name, kept out of the keys', () => {
    expect(starterTokens('   ', 'Mon site web', 2026)).toEqual({
      year: '2026',
      project: 'Mon site web',
      projectKey: '',
    })
  })
})

describe('templates of a pack', () => {
  const notebooksOf = (pack: FilledStarterPack | undefined) =>
    pack?.templates.map((template) => parseTemplate(template.body).fields.notebook)

  test('come from the gallery, with the notebook of the pack in their front matter', () => {
    const [product] = packs('en', ['product'])
    const entry = templateCatalog.en.find((item) => item.key === 'bug-report')

    expect(product?.templates[0]).toMatchObject({ key: 'bug-report', title: entry?.title })
    expect(product?.templates[0]?.body.replace('notebook: ["Product", "Bugs"]\n', '')).toBe(entry?.body)
  })

  test('follow the year and the project name, quotes and slashes included', () => {
    expect(notebooksOf(packs('en', ['journal'])[0])).toEqual([['Journal', '2026']])
    expect(notebooksOf(packs('fr', ['agent-project'], 'Say "$1" / A')[0])).toEqual([
      ['Say "$1" / A'],
      ['Say "$1" / A', 'Pages'],
    ])
  })

  test('keep the gallery text when they name no notebook', () => {
    const [planning] = packs('en', [agentPlanningId])

    expect(planning?.templates[0]?.body).toBe(
      templateCatalog.en.find((item) => item.key === 'implementation-plan')?.body
    )
  })

  test('are left out when the gallery does not have them', () => {
    expect(fillStarterPack(starterContent.en.packs.product, tokens, []).templates).toEqual([])
  })

  test('a body without front matter gets one', () => {
    const body = withTemplateNotebook('# Title\n\n---\n', ['Work'])

    expect(body).toBe('---\nnotebook: ["Work"]\n---\n\n# Title\n\n---\n')
    expect(parseTemplate(body).fields.notebook).toEqual(['Work'])
  })
})

describe('gallery themes', () => {
  const dev = templateCatalog.en.filter((entry) => entry.theme === 'dev')
  const withPacks = (...chosen: FilledStarterPack[]) => input({ packs: chosen })

  test('add their entries as they are, with their gallery key and nothing else', () => {
    const writes = planStarterContent(withPacks(galleryPack(templateCatalog.en, ['dev'])))

    expect(writes.every((write) => write.entity === 'templates')).toBe(true)
    expect(records(writes, 'templates').map((item) => [item.catalog_key, item.title, item.body])).toEqual(
      dev.map((entry) => [entry.key, entry.title, entry.body])
    )
  })

  test('have identifiers stable from one device to another, whatever the themes picked with them', () => {
    const ids = (themes: Parameters<typeof galleryPack>[1]) =>
      records(planStarterContent(withPacks(galleryPack(templateCatalog.en, themes))), 'templates')
        .filter((item) => dev.some((entry) => entry.key === item.catalog_key))
        .map((item) => item.id)

    expect(ids(['work', 'dev'])).toEqual(ids(['dev']))
  })

  test('do not repeat the templates of a structure, which keep their notebook', () => {
    const templates = records(
      planStarterContent(withPacks(...packs('en', ['product']), galleryPack(templateCatalog.en, ['dev']))),
      'templates'
    )
    const reports = templates.filter((item) => item.catalog_key === 'bug-report')

    expect(reports).toHaveLength(1)
    expect(parseTemplate(reports[0]?.body ?? '').fields.notebook).toEqual(['Product', 'Bugs'])
    expect(new Set(templates.map((item) => item.catalog_key)).size).toBe(templates.length)
  })

  test('do not add an entry the user already has a copy of, even renamed', () => {
    const copy = buildTemplate({ userId, id: 'copy', now }, { title: 'My bugs', catalogKey: 'bug-report' })
    const base = withPacks(galleryPack(templateCatalog.en, ['dev']))

    const templates = records(
      planStarterContent({ ...base, existing: { ...base.existing, templates: [copy] } }),
      'templates'
    )

    expect(templates.map((item) => item.catalog_key)).toEqual(['feature-spec', 'code-review'])
  })

  describe('then a structure bringing the same templates', () => {
    const themed = withPacks(galleryPack(templateCatalog.en, ['dev']))
    const copies = records(planStarterContent(themed), 'templates')
    const later = '2026-12-24T10:00:00.000Z'
    const structure = (templates: readonly Template[]) =>
      input({ now: later, existing: { ...input().existing, templates } })

    test('files the untouched copies in the notebooks of the structure, without a second one', () => {
      const templates = records(planStarterContent(structure(copies)), 'templates')
      const report = copies.find((item) => item.catalog_key === 'bug-report')

      expect(templates.map((item) => [item.catalog_key, parseTemplate(item.body).fields.notebook])).toEqual([
        ['bug-report', ['Product', 'Bugs']],
        ['feature-spec', ['Product', 'Features']],
        ['decision-record', ['Product', 'Decisions']],
      ])
      expect(templates[0]).toEqual({ ...report, body: templates[0]?.body, updated_at: later })
    })

    test('leaves a copy the user edited as it is', () => {
      const edited = copies.map((item) =>
        item.catalog_key === 'bug-report' ? { ...item, body: `${item.body}\nMine` } : item
      )

      const templates = records(planStarterContent(structure(edited)), 'templates')

      expect(templates.map((item) => item.catalog_key)).toEqual(['feature-spec', 'decision-record'])
    })

    test('leaves a template of the user with the same title and text as it is', () => {
      const own = copies.map((item) => ({ ...item, catalog_key: null }))

      const templates = records(planStarterContent(structure(own)), 'templates')

      expect(templates.map((item) => item.catalog_key)).toEqual(['decision-record'])
    })

    test('changes nothing once they are filed', () => {
      const first = records(planStarterContent(structure(copies)), 'templates')

      expect(records(planStarterContent(structure(first)), 'templates')).toEqual([])
    })
  })

  test('add nothing the second time', () => {
    const base = withPacks(galleryPack(templateCatalog.en, ['dev', 'life']))

    const second = planStarterContent({ ...base, existing: after(base, planStarterContent(base)) })

    expect(second).toEqual([])
  })
})

describe('identifiers', () => {
  test('are valid UUIDs (version 5), stable for a user and a key', () => {
    const id = starterId(userId, 'en/product/notebooks/product')

    expect(validate(id)).toBe(true)
    expect(version(id)).toBe(5)
    expect(starterId(userId, 'en/product/notebooks/product')).toBe(id)
  })

  test('differ from one user to another and from one key to another', () => {
    expect(starterId(otherUserId, 'k')).not.toBe(starterId(userId, 'k'))
    expect(starterId(userId, 'k2')).not.toBe(starterId(userId, 'k'))
  })

  test('of a starter template derives from its pack and key, whatever the language', () => {
    const [report] = records(planStarterContent(input()), 'templates')

    expect(report?.id).toBe(starterId(userId, 'product/templates/bug-report'))
  })

  // Regression (issue #142): a French and an English device each added their set.
  test('are the same in French and in English, but for the notes and their tags', () => {
    const ids: readonly StarterPackId[] = ['product', 'learning', 'journal', 'agent-project', agentPlanningId]
    const candidates = (locale: 'fr' | 'en') => {
      const filled = ids.map((id) => {
        const content = starterContent[locale]
        const tokensOfToday = starterTokens('', content.defaultProjectName, 2026)
        return fillStarterPack(content.packs[id], tokensOfToday, templateCatalog[locale])
      })
      return starterCandidateIds({ userId, locale, packs: filled })
    }
    const [fr, en] = [candidates('fr'), candidates('en')]

    expect([fr.notebooks, fr.tags, fr.templates]).toEqual([en.notebooks, en.tags, en.templates])
    expect(fr.notes).not.toEqual(en.notes)
    expect(fr.note_tags).not.toEqual(en.note_tags)
  })

  test('the candidates list every id the plan writes on an empty library', () => {
    const base = input({ packs: packs('en', ['product', agentPlanningId]) })
    const candidates = starterCandidateIds(base)
    const writes = planStarterContent(base)

    for (const entity of ['notebooks', 'tags', 'templates', 'notes', 'note_tags'] as const) {
      expect(records(writes, entity).map((record) => record.id)).toEqual(candidates[entity])
    }
  })
})

test('notebook paths name every level', () => {
  const [product] = packs('en', ['product'])

  expect(notebookPaths(product?.notebooks ?? []).slice(0, 2)).toEqual(['Product', 'Product › Features'])
  expect(
    notebookPaths([
      { key: 'a', name: 'A', children: [{ key: 'b', name: 'B', children: [{ key: 'c', name: 'C' }] }] },
    ])
  ).toEqual(['A', 'A › B', 'A › B › C'])
})

describe('plan on an empty library', () => {
  test('creates the notebooks as a tree, in order, with their icons', () => {
    const notebooks = records(planStarterContent(input()), 'notebooks')
    const root = notebooks.find((item) => item.name === 'Product')

    expect(notebooks.map((item) => item.name)).toEqual([
      'Product',
      'Features',
      'Bugs',
      'Decisions',
      'Release notes',
    ])
    expect(root).toMatchObject({ parent_id: null, icon: 'briefcase', is_default: false, revision: 0 })
    expect(notebooks.slice(1).every((item) => item.parent_id === root?.id)).toBe(true)
    expect(notebooks.slice(1).map((item) => item.position)).toEqual([1, 2, 3, 4])
  })

  test('creates the tags with their pastel and the templates with their body', () => {
    const writes = planStarterContent(input())

    expect(records(writes, 'tags').map((tag) => [tag.name, tag.color])).toEqual([
      ['feature', 'mint'],
      ['bug', 'rose'],
      ['decision', 'lavender'],
    ])
    expect(records(writes, 'templates').map((template) => template.title)).toEqual([
      'Bug report',
      'Feature spec',
      'Decision record (ADR)',
    ])
    expect(records(writes, 'templates')[0]?.body).toContain('<!-- agent:')
    expect(records(writes, 'templates').map((template) => template.catalog_key)).toEqual([
      'bug-report',
      'feature-spec',
      'decision-record',
    ])
  })

  test('places top-level notebooks after the existing ones', () => {
    const inbox = buildNotebook({ userId, id: 'inbox', now }, { name: 'Inbox', parentId: null, position: 1 })

    const notebooks = records(
      planStarterContent(
        input({ packs: packs('en', ['learning']), existing: { ...input().existing, notebooks: [inbox] } })
      ),
      'notebooks'
    )

    expect(notebooks.map((item) => [item.name, item.position])).toEqual([
      ['Learning', 2],
      ['Research', 3],
      ['Tools', 4],
    ])
  })

  test('names the project notebook as asked', () => {
    const notebooks = records(
      planStarterContent(input({ packs: packs('en', ['agent-project'], 'Blog') })),
      'notebooks'
    )

    expect(notebooks.map((item) => item.name)).toEqual(['Blog', 'Design', 'Pages'])
  })

  test('puts the starter note in the default notebook, tagged', () => {
    const writes = planStarterContent(input({ packs: packs('en', [agentPlanningId]) }))
    const [note] = records(writes, 'notes')
    const [tag] = records(writes, 'tags')

    expect(note).toMatchObject({ title: 'Plan with your agent', notebook_id: 'inbox', status: 'none' })
    expect(records(writes, 'note_tags')).toMatchObject([{ note_id: note?.id, tag_id: tag?.id }])
    expect(records(writes, 'templates').map((template) => template.title)).toEqual(['Implementation plan'])
  })

  test('leaves the starter note out when there is no notebook for it', () => {
    const writes = planStarterContent(
      input({ packs: packs('en', [agentPlanningId]), defaultNotebookId: null })
    )

    expect(records(writes, 'notes')).toEqual([])
    expect(records(writes, 'note_tags')).toEqual([])
    expect(records(writes, 'templates')).toHaveLength(1)
  })

  test('creates the content of the language asked for', () => {
    const writes = planStarterContent(input({ locale: 'fr', packs: packs('fr', ['product']) }))

    expect(records(writes, 'notebooks').map((item) => item.name)).toContain('Fonctionnalités')
  })
})

describe('applied again', () => {
  const everything = packs('en', ['product', 'learning', 'journal', 'agent-project', agentPlanningId])

  test('plans nothing the second time', () => {
    const base = input({ packs: everything })
    const first = planStarterContent(base)

    const second = planStarterContent({ ...base, existing: after(base, first) })

    expect(first.length).toBeGreaterThan(0)
    expect(second).toEqual([])
  })

  test('two devices plan the same rows, so the sync merges them', () => {
    const first = planStarterContent(input({ packs: everything }))
    const second = planStarterContent(input({ packs: everything, now: '2026-12-12T08:00:00.000Z' }))

    expect(second.map((write) => [write.entity, write.record.id])).toEqual(
      first.map((write) => [write.entity, write.record.id])
    )
  })

  test('only adds what a second structure brings', () => {
    const base = input()
    const first = planStarterContent(base)

    const second = planStarterContent({
      ...base,
      packs: packs('en', ['product', 'journal']),
      existing: after(base, first),
    })

    expect(records(second, 'notebooks').map((item) => item.name)).toEqual(['Journal', '2026'])
    expect(records(second, 'templates').map((item) => item.title)).toEqual(['Daily report'])
  })

  test('a renamed or moved starter notebook is still recognized by its id', () => {
    const base = input()
    const first = planStarterContent(base)
    const existing = after(base, first)
    const renamed = existing.notebooks.map((item) =>
      item.name === 'Features' ? { ...item, name: 'Ideas', parent_id: null } : item
    )

    const second = planStarterContent({ ...base, existing: { ...existing, notebooks: renamed } })

    expect(second).toEqual([])
  })

  // Accounts filled before the identifiers were language-free (issue #142).
  test('recognizes a renamed notebook created under an identifier holding a language', () => {
    const mine = buildNotebook(
      { userId, id: starterId(userId, 'fr/product/notebooks/product'), now },
      { name: 'Mon produit', parentId: null, position: 1 }
    )

    const notebooks = records(
      planStarterContent(input({ existing: { ...input().existing, notebooks: [mine] } })),
      'notebooks'
    )

    expect(notebooks.map((item) => item.name)).not.toContain('Product')
    expect(notebooks.every((item) => item.parent_id === mine.id)).toBe(true)
  })

  test('another project name creates another project', () => {
    const base = input({ packs: packs('en', ['agent-project'], 'Blog') })
    const first = planStarterContent(base)

    const second = planStarterContent({
      ...base,
      packs: packs('en', ['agent-project'], 'Shop'),
      existing: after(base, first),
    })

    expect(records(second, 'notebooks').map((item) => item.name)).toEqual(['Shop', 'Design', 'Pages'])
    expect(records(second, 'templates')).toEqual([])
  })
})

describe('with content the user already has', () => {
  test('reuses a notebook of the same name at the same place, whatever the case', () => {
    const mine: Notebook = buildNotebook(
      { userId, id: 'mine', now },
      { name: 'PRODUCT', parentId: null, position: 1 }
    )

    const notebooks = records(
      planStarterContent(input({ existing: { ...input().existing, notebooks: [mine] } })),
      'notebooks'
    )

    expect(notebooks.map((item) => item.name)).not.toContain('Product')
    expect(notebooks.every((item) => item.parent_id === 'mine')).toBe(true)
  })

  test('does not take a notebook of the same name elsewhere in the tree', () => {
    const parent = buildNotebook({ userId, id: 'work', now }, { name: 'Work', parentId: null, position: 1 })
    const nested = buildNotebook(
      { userId, id: 'nested', now },
      { name: 'Product', parentId: 'work', position: 1 }
    )

    const notebooks = records(
      planStarterContent(input({ existing: { ...input().existing, notebooks: [parent, nested] } })),
      'notebooks'
    )

    expect(notebooks.map((item) => item.name)).toContain('Product')
  })

  test('reuses a tag and a template of the same name', () => {
    const tag: Tag = buildTag({ userId, id: 'my-bug', now }, 'Bug', 'sun')
    const template: Template = buildTemplate({ userId, id: 'my-template', now }, { title: 'bug report' })

    const writes = planStarterContent(
      input({ existing: { ...input().existing, tags: [tag], templates: [template] } })
    )

    expect(records(writes, 'tags').map((item) => item.name)).toEqual(['feature', 'decision'])
    expect(records(writes, 'templates').map((item) => item.title)).not.toContain('Bug report')
  })

  test('links the starter note to an existing tag of the same name', () => {
    const tag: Tag = buildTag({ userId, id: 'my-plan', now }, 'Plan', 'sun')

    const writes = planStarterContent(
      input({ packs: packs('en', [agentPlanningId]), existing: { ...input().existing, tags: [tag] } })
    )

    expect(records(writes, 'tags')).toEqual([])
    expect(records(writes, 'note_tags').map((link) => link.tag_id)).toEqual(['my-plan'])
  })

  test('does not add the starter note next to a note of the same title', () => {
    const note: Note = buildNote(
      { userId, id: 'mine', now },
      { notebookId: 'inbox', title: 'Plan with your agent' }
    )

    const writes = planStarterContent(
      input({ packs: packs('en', [agentPlanningId]), existing: { ...input().existing, notes: [note] } })
    )

    expect(records(writes, 'notes')).toEqual([])
    expect(records(writes, 'note_tags')).toEqual([])
  })
})

describe('after a deletion for good', () => {
  test('creates the item again under a fresh id, its children under it', () => {
    const base = input()
    const rootId = starterCandidateIds(base).notebooks[0] ?? ''

    const notebooks = records(planStarterContent({ ...base, deletedIds: new Set([rootId]) }), 'notebooks')

    expect(notebooks[0]).toMatchObject({ id: 'fresh-1', name: 'Product' })
    expect(notebooks.slice(1).every((item) => item.parent_id === 'fresh-1')).toBe(true)
    expect(notebooks.slice(1).map((item) => item.id)).toEqual(starterCandidateIds(base).notebooks.slice(1))
  })

  test('then finds it by name the next time', () => {
    const base = input()
    const deletedIds = new Set(starterCandidateIds(base).notebooks.slice(0, 1))
    const first = planStarterContent({ ...base, deletedIds })

    const second = planStarterContent({ ...base, deletedIds, existing: after(base, first) })

    expect(second).toEqual([])
  })
})
