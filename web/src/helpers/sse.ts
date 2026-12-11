/**
 * Reads a `text/event-stream` body and yields the `data` of each event
 * (the lines of a multi-line `data` joined by a line break). Comments,
 * event names and ids are skipped: the callers only need the payloads.
 */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let data: string[] = []
  try {
    for (;;) {
      const { done, value } = await reader.read()
      buffer += done ? '\n\n' : decoder.decode(value, { stream: true })
      const lines = buffer.split(/\r?\n/)
      // The last piece may be an unfinished line: kept for the next chunk.
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (line === '') {
          if (data.length > 0) yield data.join('\n')
          data = []
        } else if (line.startsWith('data:')) {
          data.push(line.slice(5).replace(/^ /, ''))
        }
      }
      if (done) return
    }
  } finally {
    // Left early (a failure, an abort): the connection is closed, not kept until collected.
    await reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
