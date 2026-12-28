import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { openAiCompatibleBaseUrls } from '@calepin/shared'
import { brand } from '@calepin/shared/brand'
import { connectExamples, ruleExample, scriptExample } from './agent_examples'
import { agentsPageMessages } from './agents_page'

const locales = ['fr', 'en'] as const
const sources = ['read_tools', 'write_tools', 'attachment_tools']
  .map((name) => readFileSync(new URL(`../../../server/app/mcp/${name}.ts`, import.meta.url), 'utf8'))
  .join('\n')
const names = (pattern: RegExp) => [...sources.matchAll(pattern)].map((match) => match[1]).sort()
const serverTools = names(/registerTool\(\s*'(\w+)'/g)
const readTools = names(/tool: '(\w+)', action: 'read'/g)

/** The value with every text blanked: its keys and the length of its lists. */
function shape(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shape)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)]))
  }
  return ''
}

test('gives both locales the same content', () => {
  expect(shape(agentsPageMessages.en)).toEqual(shape(agentsPageMessages.fr))
})

test('gives each template its own icon, the same in both locales', () => {
  const icons = agentsPageMessages.fr.templates.items.map((item) => item.icon)

  expect(new Set(icons).size).toBe(icons.length)
  expect(agentsPageMessages.en.templates.items.map((item) => item.icon)).toEqual(icons)
})

test('lists exactly the MCP tools of the server, the read ones under read access', () => {
  expect(readTools.length).toBeGreaterThan(0)
  for (const locale of locales) {
    const [read, write] = agentsPageMessages[locale].tools.groups.map((group) => group.items.map((tool) => tool.name).sort())
    expect(read, locale).toEqual(readTools)
    expect([...read!, ...write!].sort(), locale).toEqual(serverTools)
  }
})

test('names the AI providers the web app may call, and no open-ended promise', () => {
  const providers = ['anthropic', ...Object.keys(openAiCompatibleBaseUrls)].sort()
  for (const locale of locales) {
    const [remote, local] = agentsPageMessages[locale].assistant.bullets
    const listed = remote!.split(/\s*:\s*/)[1]!.split(/, | ou | or /)
    const onDevice = local!.match(/Ollama|LM Studio/g) ?? []
    const names = [...listed, ...onDevice].map((name) => name.toLowerCase().replace(' ', ''))
    expect(names.sort(), locale).toEqual(providers)
  }
})

test('never writes the product name: it comes from the brand file', () => {
  expect(JSON.stringify(agentsPageMessages)).not.toContain(brand.shortName)
})

test('shows the connection commands of the production server, without a real token', () => {
  for (const snippet of Object.values(connectExamples)) {
    expect(snippet).toContain(`https://${brand.appDomain}/mcp`)
    expect(snippet).toContain('cpn_…')
  }
})

test('shows the rule for the example notebook in the language of the page', () => {
  expect(ruleExample('Mon projet', 'fr')).toContain('Carnet de ce projet : "Mon projet"')
  expect(ruleExample('My project', 'en')).toContain('Notebook of this project: "My project"')
})

test('sends the example note to the local server as JSON', () => {
  const command = scriptExample({ title: 'Backup finished', tag: 'scripts' })
  expect(command).toContain('http://127.0.0.1:46110/v1/notes')
  expect(command).toContain(`'{"title":"Backup finished","tags":["scripts"]}'`)
})
