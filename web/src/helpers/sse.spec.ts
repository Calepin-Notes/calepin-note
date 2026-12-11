import { describe, expect, test } from 'vitest'
import { sseData } from './sse'

function streamOf(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk))
      controller.close()
    },
  })
}

async function collect(chunks: string[]): Promise<string[]> {
  const events: string[] = []
  for await (const data of sseData(streamOf(chunks))) events.push(data)
  return events
}

describe('sseData', () => {
  test('yields the data of each event', async () => {
    expect(await collect(['data: one\n\ndata: two\n\n'])).toEqual(['one', 'two'])
  })

  test('joins an event cut across chunks', async () => {
    expect(await collect(['data: {"a"', ':1}\n', '\ndata: [DONE]\n\n'])).toEqual(['{"a":1}', '[DONE]'])
  })

  test('skips comments, event names and ids', async () => {
    expect(await collect([': ping\n\nevent: delta\nid: 3\ndata: kept\n\n'])).toEqual(['kept'])
  })

  test('joins the lines of a multi-line data field', async () => {
    expect(await collect(['data: first\ndata: second\n\n'])).toEqual(['first\nsecond'])
  })

  test('accepts CRLF line ends and data without a space', async () => {
    expect(await collect(['data:one\r\n\r\ndata: two\r\n\r\n'])).toEqual(['one', 'two'])
  })

  test('yields a last event that no blank line closes', async () => {
    expect(await collect(['data: last'])).toEqual(['last'])
  })

  test('yields nothing for an empty body', async () => {
    expect(await collect([])).toEqual([])
  })

  test('closes the connection when the reader stops before the end', async () => {
    let cancelled = false
    const encoder = new TextEncoder()
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('data: one\n\ndata: two\n\n'))
      },
      cancel() {
        cancelled = true
      },
    })

    for await (const data of sseData(body)) {
      expect(data).toBe('one')
      break
    }

    expect(cancelled).toBe(true)
  })
})
