const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025'

interface MailpitSummary {
  ID: string
  To: Array<{ Address: string }>
}

/**
 * Waits for the latest e-mail sent to `address` and returns the first link
 * of its text body that matches `pathPart`, as a path with its query.
 */
export async function waitForMailLink(address: string, pathPart: string): Promise<string> {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    const list = (await (await fetch(`${MAILPIT_URL}/api/v1/messages`)).json()) as {
      messages: MailpitSummary[]
    }
    const message = list.messages.find((item) => item.To.some((to) => to.Address === address))
    if (message) {
      const detail = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${message.ID}`)).json()) as {
        Text: string
      }
      const link = detail.Text.split(/\s+/).find((word) => word.includes(pathPart))
      // The mail points to APP_URL; the test opens the path on the app under test.
      if (link) {
        const url = new URL(link)
        return `${url.pathname}${url.search}`
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error(`No e-mail with "${pathPart}" received by ${address}`)
}
