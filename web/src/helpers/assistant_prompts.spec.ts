import { describe, expect, test } from 'vitest'
import {
  assistantPresets,
  buildEditRequest,
  cleanPrompt,
  cleanProposal,
  contextLimit,
  fitProposal,
  parseCustomPrompts,
  presetInstructions,
  promptLimits,
} from './assistant_prompts'

describe('presets', () => {
  test('cover the presets of the specification, each with an instruction', () => {
    expect(assistantPresets).toEqual(['fix', 'summarize', 'reformat', 'table', 'list', 'mermaid'])
    for (const preset of assistantPresets) expect(presetInstructions[preset]).not.toBe('')
  })
})

describe('parseCustomPrompts', () => {
  test('is empty for nothing stored or broken JSON', () => {
    expect(parseCustomPrompts(null)).toEqual([])
    expect(parseCustomPrompts('[oops')).toEqual([])
    expect(parseCustomPrompts('{"id":"a"}')).toEqual([])
  })

  test('keeps well-formed prompts and drops the others', () => {
    const raw = JSON.stringify([
      { id: 'a', name: 'Translate', instruction: 'Translate into English.', extra: true },
      { id: 'b', name: 'No instruction' },
      { id: 'c', name: '  ', instruction: 'Blank name' },
      'text',
    ])

    expect(parseCustomPrompts(raw)).toEqual([
      { id: 'a', name: 'Translate', instruction: 'Translate into English.' },
    ])
  })

  test('cuts long texts and long lists', () => {
    const prompt = { id: 'a', name: 'n'.repeat(100), instruction: 'i'.repeat(3000) }
    const raw = JSON.stringify(Array.from({ length: 60 }, () => prompt))

    const prompts = parseCustomPrompts(raw)

    expect(prompts).toHaveLength(promptLimits.count)
    expect(prompts[0]?.name).toHaveLength(promptLimits.name)
    expect(prompts[0]?.instruction).toHaveLength(promptLimits.instruction)
  })
})

describe('cleanPrompt', () => {
  test('trims both texts and cuts them to their limits', () => {
    const long = { name: `  ${'n'.repeat(100)}`, instruction: `${'i'.repeat(3000)}  ` }

    expect(cleanPrompt(long)).toEqual({
      name: 'n'.repeat(promptLimits.name),
      instruction: 'i'.repeat(promptLimits.instruction),
    })
  })

  test('is null when a text is blank', () => {
    expect(cleanPrompt({ name: ' ', instruction: 'x' })).toBeNull()
    expect(cleanPrompt({ name: 'x', instruction: ' ' })).toBeNull()
  })
})

describe('buildEditRequest', () => {
  test('sends the title, the passage, the note around it and the instruction', () => {
    const body = 'Intro line\nthe passage\nOutro line'
    const from = body.indexOf('the passage')

    const request = buildEditRequest({
      title: 'Trip',
      body,
      from,
      to: from + 'the passage'.length,
      instruction: '  Make it formal.  ',
    })

    expect(request.user).toBe(
      [
        'Note title: Trip',
        '<note_before>\nIntro line\n\n</note_before>',
        '<passage>\nthe passage\n</passage>',
        '<note_after>\n\nOutro line\n</note_after>',
        '<instruction>\nMake it formal.\n</instruction>',
      ].join('\n\n')
    )
    expect(request.system).toContain('replacement text only')
  })

  test('names an untitled note as such', () => {
    const request = buildEditRequest({ title: ' ', body: 'abc', from: 0, to: 3, instruction: 'x' })

    expect(request.user).toContain('Note title: (untitled)')
  })

  test('cuts the context to the nearest characters on each side', () => {
    const before = `${'a'.repeat(contextLimit)}NEAR-BEFORE`
    const after = `NEAR-AFTER${'z'.repeat(contextLimit)}`
    const body = `${before}passage${after}`

    const request = buildEditRequest({
      title: 'Long',
      body,
      from: before.length,
      to: before.length + 'passage'.length,
      instruction: 'x',
    })

    expect(request.user).toContain('NEAR-BEFORE\n</note_before>')
    expect(request.user).toContain('<note_after>\nNEAR-AFTER')
    expect(request.user.length).toBeLessThan(2 * contextLimit + 200)
  })
})

describe('cleanProposal', () => {
  test('removes the blank lines around the reply', () => {
    expect(cleanProposal('\n\nHello\n\n')).toBe('Hello')
  })

  test('keeps the indentation of the first line', () => {
    expect(cleanProposal('  - nested item\n')).toBe('  - nested item')
  })

  test('unwraps a reply wrapped in a Markdown fence', () => {
    expect(cleanProposal('```markdown\n# Title\n\ntext\n```')).toBe('# Title\n\ntext')
    expect(cleanProposal('```\nplain\n```')).toBe('plain')
  })

  test('keeps a fence of another language: it is the content', () => {
    const diagram = '```mermaid\ngraph TD\n  A --> B\n```'

    expect(cleanProposal(diagram)).toBe(diagram)
  })

  test('keeps a reply made of several code blocks', () => {
    const reply = '```\none\n```\ntext\n```\ntwo\n```'

    expect(cleanProposal(reply)).toBe(reply)
  })
})

describe('fitProposal', () => {
  test('gives back the line break of a selection of whole lines', () => {
    expect(fitProposal('one line\n', 'another')).toBe('another\n')
  })

  test('leaves the proposal alone otherwise', () => {
    expect(fitProposal('word', 'other')).toBe('other')
    expect(fitProposal('line\n', 'other\n')).toBe('other\n')
  })
})
