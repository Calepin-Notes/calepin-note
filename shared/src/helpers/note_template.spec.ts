import { expect, test } from 'vitest'
import { frontMatterBlock } from './front_matter.js'
import {
  fillPlaceholders,
  formatDatePattern,
  parseTemplate,
  readYamlScalar,
  removeAgentBlocks,
  renderTemplate,
  splitFrontMatter,
  templateAgentInstructions,
} from './note_template.js'

/** 8 December 2026, 09:05:07 in the device's time zone. */
const now = new Date(2026, 11, 8, 9, 5, 7)
const context = { now, locale: 'en' as const }

test('reads every field of a front matter and keeps the body after it', () => {
  const source = [
    '---',
    'title: "Meeting {{date}}"',
    "tags: [work, 'team sync']",
    'notebook:',
    '  - Work',
    '  - Projects',
    'status: active',
    '---',
    '# Agenda',
  ].join('\n')

  const parsed = parseTemplate(source)

  expect(parsed.fields).toEqual({
    title: 'Meeting {{date}}',
    tags: ['work', 'team sync'],
    notebook: ['Work', 'Projects'],
    status: 'active',
  })
  expect(parsed.body).toBe('# Agenda')
})

test('returns empty fields and the whole text without a front matter', () => {
  const parsed = parseTemplate('# Just a body\n---\nmore')

  expect(parsed.fields).toEqual({ title: null, tags: [], notebook: null, status: null })
  expect(parsed.body).toBe('# Just a body\n---\nmore')
})

test('treats an unclosed front matter as body text', () => {
  const source = '---\ntitle: Lost\n# Body'

  expect(parseTemplate(source)).toEqual({
    fields: { title: null, tags: [], notebook: null, status: null },
    body: source,
  })
})

test('accepts a plain notebook name, a single tag and Windows line endings', () => {
  const parsed = parseTemplate('---\r\nnotebook: Inbox\r\ntags: idea\r\n---\r\nBody')

  expect(parsed.fields.notebook).toEqual(['Inbox'])
  expect(parsed.fields.tags).toEqual(['idea'])
  expect(parsed.body).toBe('Body')
})

test('ignores unknown keys, comments, invalid statuses and stray lines', () => {
  const source = '---\n# a comment\ncolor: red\nstatus: maybe\nnot yaml at all\n- orphan\n---\n'

  expect(parseTemplate(source).fields).toEqual({ title: null, tags: [], notebook: null, status: null })
})

test('reads back the front matter written by the export', () => {
  const block = frontMatterBlock({
    id: '1',
    title: 'Say "hi"\\ there',
    notebook: ['A / B', 'C'],
    tags: ['x: y', '#hash'],
    status: 'on_hold',
    pinned: false,
    created_at: '2026-12-08T00:00:00.000Z',
    updated_at: '2026-12-08T00:00:00.000Z',
  })

  expect(parseTemplate(`${block}\nBody`).fields).toEqual({
    title: 'Say "hi"\\ there',
    tags: ['x: y', '#hash'],
    notebook: ['A / B', 'C'],
    status: 'on_hold',
  })
})

test('reads quoted, escaped and commented scalars', () => {
  expect(readYamlScalar('"tab\\there \\u00e9"')).toBe('tab\there é')
  expect(readYamlScalar("'it''s'")).toBe("it's")
  expect(readYamlScalar('plain value # comment')).toBe('plain value')
  expect(readYamlScalar('"unterminated')).toBe('"unterminated')
  expect(readYamlScalar('"\\U00110000"')).toBe('\uFFFD')
})

test('splits a front matter closed by dots and drops a byte order mark', () => {
  expect(splitFrontMatter('\uFEFF---\nstatus: none\n...\nBody')).toEqual({
    yaml: ['status: none'],
    body: 'Body',
  })
})

test('fills date placeholders in the app locale', () => {
  expect(fillPlaceholders('{{date}}', context)).toBe('Dec 8, 2026')
  expect(fillPlaceholders('{{ time }}', context)).toMatch(/^9:05\sAM$/)
  expect(fillPlaceholders('{{datetime}}', { ...context, locale: 'fr' })).toBe('8 déc. 2026, 09:05')
})

test('fills date patterns with their tokens', () => {
  expect(fillPlaceholders('{{date:YYYY-MM-DD}}', context)).toBe('2026-12-08')
  expect(fillPlaceholders('{{time:HH:mm:ss}}', context)).toBe('09:05:07')
  expect(formatDatePattern(now, 'dddd DD MMMM', 'fr')).toBe('mardi 08 décembre')
})

test('fills the title and leaves unknown placeholders as they are', () => {
  const text = '# {{title}} {{author}} {{title:x}} {{constructor}}'

  expect(fillPlaceholders(text, { ...context, title: 'Weekly' })).toBe(
    '# Weekly {{author}} {{title:x}} {{constructor}}'
  )
  expect(fillPlaceholders('{{title}}', context)).toBe('{{title}}')
})

test('writes an escaped placeholder as it is, without its backslash', () => {
  const text = String.raw`\{{date}} \{{ time }} \{{date:YYYY-MM-DD}} \{{title}} {{date:YYYY}}`

  expect(fillPlaceholders(text, { ...context, title: 'Weekly' })).toBe(
    '{{date}} {{ time }} {{date:YYYY-MM-DD}} {{title}} 2026'
  )
  // The title of a note has no `{{title}}` to fill: the escape still goes.
  expect(fillPlaceholders(String.raw`\{{title}}`, context)).toBe('{{title}}')
})

test('takes a single backslash off, so the escape itself can be written', () => {
  expect(fillPlaceholders(String.raw`\\{{date}}`, context)).toBe(String.raw`\{{date}}`)
})

test('leaves a backslash alone before anything but a placeholder', () => {
  const text = String.raw`\{{author}} \{{title:x}} \{date} \frac{{a}} C:\notes \n`

  expect(fillPlaceholders(text, { ...context, title: 'Weekly' })).toBe(text)
})

test('escapes a placeholder in the front matter title, quoted or not', () => {
  const titled = (title: string) => renderTemplate(`---\ntitle: ${title}\n---\n# {{title}}`, context)

  for (const title of [
    String.raw`"Use \{{date}}"`,
    String.raw`"Use \\{{date}}"`,
    String.raw`'Use \{{date}}'`,
    String.raw`Use \{{date}}`,
  ]) {
    expect(titled(title)).toMatchObject({ title: 'Use {{date}}', body: '# Use {{date}}' })
  }
})

test('removes agent blocks on their own lines and inside lines', () => {
  const text =
    'Intro\n<!-- agent: fill the agenda\nfrom the calendar -->\nKeep <!-- agent: inline --> this\n<!-- a normal comment -->'

  expect(removeAgentBlocks(text)).toBe('Intro\nKeep  this\n<!-- a normal comment -->')
})

test('never removes the text between two separate comments', () => {
  const text = '<!-- agent: a --> kept\n<!-- other -->\n'

  expect(removeAgentBlocks(text)).toBe(' kept\n<!-- other -->\n')
})

test('lists the agent instructions of a template', () => {
  expect(templateAgentInstructions('<!-- agent:  Summarize -->\n<!--agent:\nTwo\n-->')).toEqual([
    'Summarize',
    'Two',
  ])
})

test('removes an agent block alone on the last line, with spaces around it', () => {
  expect(removeAgentBlocks('Keep\n  <!-- AGENT: last -->\t')).toBe('Keep\n')
})

test('keeps an unclosed agent block and everything after it', () => {
  const text = '<!-- agent: a --> x <!-- agent: open\nrest'

  expect(removeAgentBlocks(text)).toBe(' x <!-- agent: open\nrest')
  expect(templateAgentInstructions(text)).toEqual(['a'])
})

/** Milliseconds `run` takes. */
function timed(run: () => void): number {
  const start = performance.now()
  run()
  return performance.now() - start
}

const megabyte = 1_000_000

test('handles a megabyte of unclosed agent blocks in linear time', () => {
  const text = '<!-- agent: x '.repeat(megabyte / 14)

  expect(timed(() => removeAgentBlocks(text))).toBeLessThan(200)
  expect(timed(() => templateAgentInstructions(text))).toBeLessThan(200)
})

test('handles a megabyte of agent blocks on one line in linear time', () => {
  const text = '<!--agent:-->'.repeat(megabyte / 13)

  expect(timed(() => removeAgentBlocks(text))).toBeLessThan(200)
})

test('handles a megabyte of spaces in an unclosed placeholder in linear time', () => {
  const text = `{{date:${' '.repeat(megabyte)}`

  expect(timed(() => fillPlaceholders(text, context))).toBeLessThan(200)
  expect(timed(() => fillPlaceholders(`{{title${' '.repeat(megabyte)}`, context))).toBeLessThan(200)
})

test('handles repeated unclosed placeholder openings in linear time', () => {
  expect(timed(() => fillPlaceholders('{{a:'.repeat(250_000), context))).toBeLessThan(200)
  expect(timed(() => fillPlaceholders('{{date:'.repeat(150_000), context))).toBeLessThan(200)
  expect(timed(() => fillPlaceholders('{{title '.repeat(125_000), context))).toBeLessThan(200)
  expect(timed(() => fillPlaceholders('\\'.repeat(megabyte), context))).toBeLessThan(200)
  expect(timed(() => fillPlaceholders('\\{{date:'.repeat(125_000), context))).toBeLessThan(200)
})

test('does not let a placeholder format span braces or lines', () => {
  expect(fillPlaceholders('{{date:YY\nYY}} {{date:a{b}}', context)).toBe('{{date:YY\nYY}} {{date:a{b}}')
})

test("trims the spaces around a placeholder's name and format", () => {
  expect(fillPlaceholders('{{ date : YYYY }} {{ title }}', { ...context, title: 'T' })).toBe('2026 T')
})

test('renders a note from a template', () => {
  const source = [
    '---',
    'title: "Meeting {{date:YYYY-MM-DD}}"',
    'tags: [meeting]',
    'status: active',
    '---',
    '',
    '<!-- agent: list the attendees -->',
    '# {{title}}',
    'Written at {{time:HH:mm}}',
  ].join('\n')

  expect(renderTemplate(source, context)).toEqual({
    title: 'Meeting 2026-12-08',
    body: '# Meeting 2026-12-08\nWritten at 09:05',
    tags: ['meeting'],
    notebook: null,
    status: 'active',
  })
})

test('renders an empty title when the template sets none', () => {
  expect(renderTemplate('Body {{title}}', context)).toMatchObject({ title: '', body: 'Body ' })
})

test('writes the dates in the requested time zone', () => {
  const moment = new Date('2026-12-08T23:30:00Z')
  const source = '{{date:YYYY-MM-DD HH:mm}} {{date:dddd}} {{date}}'

  const tokyo = renderTemplate(source, { now: moment, locale: 'en', timeZone: 'Asia/Tokyo' })
  const newYork = renderTemplate(source, { now: moment, locale: 'en', timeZone: 'America/New_York' })

  expect(tokyo.body).toBe('2026-12-09 08:30 Wednesday Dec 9, 2026')
  expect(newYork.body).toBe('2026-12-08 18:30 Tuesday Dec 8, 2026')
})

test('formats a pattern in the requested time zone', () => {
  const moment = new Date('2026-12-31T23:00:00Z')

  expect(formatDatePattern(moment, 'YYYY MMMM', 'fr', 'Europe/Paris')).toBe('2027 janvier')
})
