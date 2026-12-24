import { describe, expect, test } from 'vitest'
import {
  entityFieldLimits,
  locales,
  parseTemplate,
  renderTemplate,
  templateAgentInstructions,
} from '@calepin/shared'
import { isNotebookIcon } from '@/helpers/notebook_icons'
import { isPastel } from '@/helpers/pastel'
import { fillStarterPack } from '@/helpers/starter_plan'
import { templateCatalog } from '@/templates_catalog/catalog'
import {
  agentPlanningId,
  projectStructureId,
  starterContent,
  starterStructureIds,
  type StarterNotebook,
  type StarterPack,
  type StarterPackId,
} from './starter_content'

const packIds: StarterPackId[] = [...starterStructureIds, agentPlanningId]

function notebookKeys(notebooks: readonly StarterNotebook[], parent = ''): string[] {
  return notebooks.flatMap((notebook) => [
    `${parent}${notebook.key}`,
    ...notebookKeys(notebook.children ?? [], `${parent}${notebook.key}/`),
  ])
}

function allNotebooks(notebooks: readonly StarterNotebook[]): StarterNotebook[] {
  return notebooks.flatMap((notebook) => [notebook, ...allNotebooks(notebook.children ?? [])])
}

/** The keys of a pack: what must be identical in every language. */
function shape(pack: StarterPack) {
  return {
    id: pack.id,
    notebooks: notebookKeys(pack.notebooks),
    tags: pack.tags.map((tag) => [tag.key, tag.color]),
    templates: pack.templates.map((template) => [template.key, template.notebook]),
    notes: pack.notes.map((note) => [note.key, note.notebook, note.tags]),
  }
}

const tokens = { year: '2026', project: 'Site "A"' }
const filled = (locale: 'fr' | 'en') =>
  packIds.map((id) => fillStarterPack(starterContent[locale].packs[id], tokens, templateCatalog[locale]))

test('every language has every pack, under its own id', () => {
  for (const locale of locales) {
    expect(Object.keys(starterContent[locale].packs).toSorted()).toEqual(packIds.toSorted())
    expect(packIds.every((id) => starterContent[locale].packs[id].id === id)).toBe(true)
    expect(starterContent[locale].defaultProjectName.trim()).not.toBe('')
  }
})

test('French and English packs have the same keys, colors and links', () => {
  expect(packIds.map((id) => shape(starterContent.fr.packs[id]))).toEqual(
    packIds.map((id) => shape(starterContent.en.packs[id]))
  )
})

test('every template of a pack is a gallery entry, in both languages', () => {
  const keys = packIds.flatMap((id) => starterContent.en.packs[id].templates.map((template) => template.key))

  for (const locale of locales) {
    expect(templateCatalog[locale].map((entry) => entry.key)).toEqual(expect.arrayContaining(keys))
  }
})

test('the texts are written in each language, not copied', () => {
  const titles = (locale: 'fr' | 'en') =>
    filled(locale).flatMap((pack) => pack.templates.map((template) => template.title))

  expect(titles('fr').some((title, index) => title === titles('en')[index])).toBe(false)
})

describe.each(locales)('in %s', (locale) => {
  const packs = filled(locale)

  test('keys are unique inside a pack', () => {
    for (const pack of packs) {
      const notebooks = notebookKeys(pack.notebooks)
      const templates = pack.templates.map((template) => template.key)
      expect(new Set(notebooks).size).toBe(notebooks.length)
      expect(new Set(pack.tags.map((tag) => tag.key)).size).toBe(pack.tags.length)
      expect(new Set(templates).size).toBe(templates.length)
    }
  })

  test('names fit the field limits and use known icons and pastels', () => {
    const notebooks = packs.flatMap((pack) => allNotebooks(pack.notebooks))
    expect(notebooks.every((item) => item.name.length <= entityFieldLimits.notebookName)).toBe(true)
    expect(notebooks.every((item) => item.icon === undefined || isNotebookIcon(item.icon))).toBe(true)
    const tags = packs.flatMap((pack) => pack.tags)
    expect(tags.every((tag) => tag.name.length <= entityFieldLimits.tagName && isPastel(tag.color))).toBe(
      true
    )
  })

  test('template and note titles are unique across packs (they are looked up by title)', () => {
    const titles = packs.flatMap((pack) => [...pack.templates, ...pack.notes].map((item) => item.title))
    expect(new Set(titles).size).toBe(titles.length)
  })

  test('each structure brings notebooks, tags and templates', () => {
    for (const id of starterStructureIds) {
      const pack = starterContent[locale].packs[id]
      expect(pack.notebooks.length, id).toBeGreaterThan(0)
      expect(pack.tags.length, id).toBeGreaterThan(0)
      expect(pack.templates.length, id).toBeGreaterThan(0)
    }
  })

  test('every template has a front matter title, an agent block, and leaves no token', () => {
    for (const template of packs.flatMap((pack) => pack.templates)) {
      const parsed = parseTemplate(template.body)
      expect(parsed.fields.title, template.key).not.toBeNull()
      expect(templateAgentInstructions(template.body).join('').trim(), template.key).not.toBe('')
      expect(template.body, template.key).not.toMatch(/%[A-Z]+%/)
    }
  })

  test('template tags are tags of the pack and template notebooks are notebooks of the pack', () => {
    for (const pack of packs) {
      const tagNames = pack.tags.map((tag) => tag.name)
      const paths = allPaths(pack.notebooks)
      for (const template of pack.templates) {
        const { fields } = parseTemplate(template.body)
        expect(
          fields.tags.every((tag) => tagNames.includes(tag)),
          template.key
        ).toBe(true)
        if (fields.notebook) expect(paths, template.key).toContainEqual(fields.notebook)
      }
    }
  })

  test('each template of a structure files its notes in a notebook, the agent example in none', () => {
    for (const pack of packs) {
      const placed = pack.templates.map((template) => parseTemplate(template.body).fields.notebook !== null)
      expect(new Set(placed), pack.id).toEqual(new Set([pack.id !== agentPlanningId]))
    }
  })

  test('a note created from a template holds no agent block and no front matter', () => {
    for (const template of packs.flatMap((pack) => pack.templates)) {
      const rendered = renderTemplate(template.body, { now: new Date('2026-12-11T10:00:00Z'), locale })
      expect(rendered.body, template.key).not.toMatch(/<!--\s*agent:/i)
      expect(rendered.body.startsWith('---'), template.key).toBe(false)
      expect(rendered.title, template.key).not.toMatch(/\{\{/)
    }
  })

  test('the daily report puts the date in its title and goes to the notebook of the year', () => {
    const journal = packs.find((pack) => pack.id === 'journal')
    const rendered = renderTemplate(journal?.templates[0]?.body ?? '', {
      now: new Date('2026-12-11T10:00:00Z'),
      locale,
      timeZone: 'UTC',
    })

    expect(rendered.title).toContain('2026-12-11')
    expect(rendered.notebook).toEqual(['Journal', '2026'])
  })

  test('the project structure is named by the user, quotes included', () => {
    const project = packs.find((pack) => pack.id === projectStructureId)
    const parsed = parseTemplate(project?.templates[0]?.body ?? '')

    expect(project?.notebooks[0]?.name).toBe('Site "A"')
    expect(parsed.fields.notebook).toEqual(['Site "A"'])
  })

  test('the example of working with an agent has its note and its "Implementation plan" template', () => {
    const planning = packs.find((pack) => pack.id === agentPlanningId)

    expect(planning?.templates.map((template) => template.key)).toEqual(['implementation-plan'])
    expect(planning?.notes.map((note) => note.key)).toEqual(['plan-with-your-agent'])
    expect(planning?.notes[0]?.body).toContain(planning?.templates[0]?.title)
  })
})

/** Paths of names from the top level, as a template front matter writes them. */
function allPaths(notebooks: readonly StarterNotebook[], parent: string[] = []): string[][] {
  return notebooks.flatMap((notebook) => {
    const path = [...parent, notebook.name]
    return [path, ...allPaths(notebook.children ?? [], path)]
  })
}
