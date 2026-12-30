import { test } from '@japa/runner'
import { readdir, readFile } from 'node:fs/promises'
import app from '@adonisjs/core/services/app'

/** Dotted paths of every message of a language file. */
function messageKeys(value: unknown, prefix: string = ''): string[] {
  if (typeof value !== 'object' || value === null) {
    return [prefix]
  }
  return Object.entries(value).flatMap(([key, child]) =>
    messageKeys(child, prefix ? `${prefix}.${key}` : key)
  )
}

async function languageKeys(locale: string): Promise<string[]> {
  const directory = app.languageFilesPath(locale)
  const entries = await readdir(directory)
  const files = entries.toSorted()
  const perFile = await Promise.all(
    files.map(async (file) => {
      const messages: unknown = JSON.parse(await readFile(`${directory}/${file}`, 'utf8'))
      return messageKeys(messages, file)
    })
  )
  return perFile.flat().sort()
}

/** Names of the rules reported by the validators: `field.report(message, name, …)`. */
async function customRuleNames(): Promise<string[]> {
  const directory = app.validatorsPath()
  const entries = await readdir(directory, { recursive: true })
  const sources = await Promise.all(
    entries
      .filter((entry) => entry.endsWith('.ts'))
      .map((entry) => readFile(`${directory}/${entry}`, 'utf8'))
  )
  const reportCall = /field\.report\(\s*(?:'[^']*'|`[^`]*`),\s*'(\w+)'/g
  return sources.flatMap((source) => [...source.matchAll(reportCall)].map((match) => match[1]))
}

test.group('Server language files', () => {
  test('fr and en hold exactly the same keys', async ({ assert }) => {
    const [fr, en] = await Promise.all([languageKeys('fr'), languageKeys('en')])

    assert.isNotEmpty(fr)
    assert.deepEqual(fr, en)
  })

  test('the message of every custom validation rule exists in both languages', async ({
    assert,
  }) => {
    const [rules, fr, en] = await Promise.all([
      customRuleNames(),
      languageKeys('fr'),
      languageKeys('en'),
    ])
    const keys = rules.map((rule) => `validator.json.shared.messages.${rule}`)

    assert.includeMembers(rules, ['httpUrl', 'isoDateTime', 'nulFree', 'timeZone', 'appVersion'])
    assert.includeMembers(fr, keys)
    assert.includeMembers(en, keys)
  })
})
