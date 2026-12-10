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

test.group('Server language files', () => {
  test('fr and en hold exactly the same keys', async ({ assert }) => {
    const [fr, en] = await Promise.all([languageKeys('fr'), languageKeys('en')])

    assert.isNotEmpty(fr)
    assert.deepEqual(fr, en)
  })

  test('the message of the httpUrl rule exists in both languages', async ({ assert }) => {
    const key = 'validator.json.shared.messages.httpUrl'

    assert.include(await languageKeys('fr'), key)
    assert.include(await languageKeys('en'), key)
  })
})
