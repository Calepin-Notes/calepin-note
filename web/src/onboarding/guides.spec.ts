import { expect, test } from 'vitest'
import { agentRulesSnippet, locales } from '@calepin/shared'
import { templateCatalog } from '@/templates_catalog/catalog'
import { agentPlanningId, starterContent } from './starter_content'
import { guideIds, guideRoute, guideRouteOf, loadGuide, splitGuideTitle } from './guides'

test('the links of the assistant point to the guide of the Help page', () => {
  expect(guideRoute).toEqual({ name: 'help', hash: '#guide' })
})

test('each guide has its own section of the Help page', () => {
  expect(guideIds.map((id) => guideRouteOf(id).hash)).toEqual(['#guide', '#guide-context'])
})

test.each(locales)('loads the guide in %s, written in that language', async (locale) => {
  const guide = await loadGuide('plan', locale)
  const { title, body } = splitGuideTitle(guide)
  const key = starterContent[locale].packs[agentPlanningId].templates[0]?.key
  const template = templateCatalog[locale].find((entry) => entry.key === key)?.title

  expect(title).not.toBe('')
  expect(template).toBeDefined()
  expect(body).toContain(template)
  expect(body).toContain('<!-- agent:')
})

test.each(locales)(
  'the guide on project context names the agents templates of the gallery in %s',
  async (locale) => {
    const { title, body } = splitGuideTitle(await loadGuide('context', locale))
    const templates = templateCatalog[locale].filter((entry) => entry.theme === 'agents')

    expect(title).not.toBe('')
    expect(templates.length).toBeGreaterThan(0)
    for (const template of templates) expect(body, template.key).toContain(`| ${template.title} |`)
    // The example of the rule is the rule of that language.
    const rule = agentRulesSnippet({ notebook: 'x', notebookId: 'y', locale })
    expect(body).toContain(rule.split('\n')[0])
  }
)

test.each(guideIds)('French and English "%s" guides have the same sections', async (id) => {
  const sections = async (locale: 'fr' | 'en') =>
    (await loadGuide(id, locale)).split('\n').filter((line) => line.startsWith('## ')).length

  expect(await sections('fr')).toBe(await sections('en'))
  expect(await loadGuide(id, 'fr')).not.toBe(await loadGuide(id, 'en'))
})

test('splits the first-level title from the rest', () => {
  expect(splitGuideTitle('# Title\n\nText\n\n## Section')).toEqual({
    title: 'Title',
    body: 'Text\n\n## Section',
  })
})

test('leaves a text without a first-level title as it is', () => {
  expect(splitGuideTitle('Text\n# Later')).toEqual({ title: '', body: 'Text\n# Later' })
  expect(splitGuideTitle('')).toEqual({ title: '', body: '' })
})
