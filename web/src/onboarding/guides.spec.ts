import { expect, test } from 'vitest'
import { locales } from '@calepin/shared'
import { agentPlanningId, starterContent } from './starter_content'
import { guideRoute, loadAgentGuide, splitGuideTitle } from './guides'

test('the links of the assistant point to the guide of the Help page', () => {
  expect(guideRoute).toEqual({ name: 'help', hash: '#guide' })
})

test.each(locales)('loads the guide in %s, written in that language', async (locale) => {
  const guide = await loadAgentGuide(locale)
  const { title, body } = splitGuideTitle(guide)
  const template = starterContent[locale].packs[agentPlanningId].templates[0]?.title ?? ''

  expect(title).not.toBe('')
  expect(body).toContain(template)
  expect(body).toContain('<!-- agent:')
})

test('French and English guides have the same sections', async () => {
  const sections = async (locale: 'fr' | 'en') =>
    (await loadAgentGuide(locale)).split('\n').filter((line) => line.startsWith('## ')).length

  expect(await sections('fr')).toBe(await sections('en'))
  expect(await loadAgentGuide('fr')).not.toBe(await loadAgentGuide('en'))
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
