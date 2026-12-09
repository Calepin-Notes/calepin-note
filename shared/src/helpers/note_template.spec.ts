import { expect, test } from 'vitest'
import { frontMatterBlock } from './front_matter.js'
import {
  fillPlaceholders,
  formatDatePattern,
  parseTemplate,
  readTagScalar,
  readYamlScalar,
  removeAgentBlocks,
  renderTemplate,
  splitFrontMatter,
  templateAgentInstructions,
  templateSourceFromNote,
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

test('reads tags written with a leading hash in a flow list, a block list or alone', () => {
  const tagsOf = (yaml: string) => parseTemplate(`---\n${yaml}\n---\n`).fields.tags

  expect(tagsOf('tags: [#meeting, idea]')).toEqual(['meeting', 'idea'])
  expect(tagsOf('tags:\n  - #idea\n  - todo')).toEqual(['idea', 'todo'])
  expect(tagsOf('tags: #meeting')).toEqual(['meeting'])
})

test('strips only one leading hash from a plain tag and keeps a quoted one', () => {
  const tagsOf = (yaml: string) => parseTemplate(`---\n${yaml}\n---\n`).fields.tags

  expect(tagsOf('tags: [#c#, "#hash"]')).toEqual(['c#', '#hash'])
})

test('still reads a hash followed by a space as a comment in tags', () => {
  const tagsOf = (yaml: string) => parseTemplate(`---\n${yaml}\n---\n`).fields.tags

  expect(tagsOf('tags: # none yet')).toEqual([])
  expect(tagsOf('tags:\n  - idea # from the inbox\n  - # nothing')).toEqual(['idea'])
})

test('keeps a hash at the start of a title as a comment, as in YAML', () => {
  expect(parseTemplate('---\ntitle: #1\n---\n').fields.title).toBe('')
})

test('reads a tag scalar with or without its hash', () => {
  expect(readTagScalar(' #idea ')).toBe('idea')
  expect(readTagScalar('idea')).toBe('idea')
  expect(readTagScalar('# comment')).toBe('')
  expect(readTagScalar("'#kept'")).toBe('#kept')
})

test('reads a quoted flow item that follows a comma and a space', () => {
  const parsed = parseTemplate('---\nnotebook: [Work, "R&D, Ops"]\ntags: [a,  \'b, c\' ]\n---\n')

  expect(parsed.fields.notebook).toEqual(['Work', 'R&D, Ops'])
  expect(parsed.fields.tags).toEqual(['a', 'b, c'])
})

test('splits an empty front matter from a body that starts with a rule', () => {
  expect(splitFrontMatter('---\n---\n---\ntitle: kept\n---\nText')).toEqual({
    yaml: [],
    body: '---\ntitle: kept\n---\nText',
  })
})

test('protects a note body that starts with a rule behind an empty front matter', () => {
  const body = '---\ntitle: kept\n---\nText'

  const source = templateSourceFromNote(body)

  expect(source).toBe(`---\n---\n${body}`)
  expect(parseTemplate(source)).toEqual({
    fields: { title: null, tags: [], notebook: null, status: null },
    body,
  })
})

test('keeps a note body that does not start with a rule as it is', () => {
  expect(templateSourceFromNote('# Day\n---\nmore')).toBe('# Day\n---\nmore')
  expect(templateSourceFromNote('')).toBe('')
  expect(templateSourceFromNote('----\nText')).toBe('----\nText')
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
})

test('handles a megabyte flow list of unclosed quotes in linear time', () => {
  const source = `---\ntags: [${' "a, \'b,'.repeat(megabyte / 8)}\n---\n`

  expect(timed(() => parseTemplate(source))).toBeLessThan(200)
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
