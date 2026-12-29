const MAILPIT_URL = process.env.MAILPIT_URL ?? 'http://localhost:8025'

interface MailpitSummary {
  ID: string
  To: Array<{ Address: string }>
}

interface MailpitMessage {
  Text: string
  HTML: string
}

async function latestMail(address: string): Promise<MailpitMessage | null> {
  const list = (await (await fetch(`${MAILPIT_URL}/api/v1/messages`)).json()) as {
    messages: MailpitSummary[]
  }
  const message = list.messages.find((item) => item.To.some((to) => to.Address === address))
  if (!message) return null
  return (await (await fetch(`${MAILPIT_URL}/api/v1/message/${message.ID}`)).json()) as MailpitMessage
}

/** Reads the latest e-mail sent to `address` until `pick` finds something in it; `what` names it in the error. */
async function waitForMail(
  address: string,
  what: string,
  pick: (mail: MailpitMessage) => string | undefined
): Promise<string> {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    const mail = await latestMail(address)
    const found = mail ? pick(mail) : undefined
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 300))
  }
  throw new Error(`No e-mail with ${what} received by ${address}`)
}

/**
 * Waits for the latest e-mail sent to `address` and returns the first link
 * of its text body that matches `pathPart`, as a path with its query.
 */
export async function waitForMailLink(address: string, pathPart: string): Promise<string> {
  const link = await waitForMail(address, `"${pathPart}"`, (mail) =>
    mail.Text.split(/\s+/).find((word) => word.includes(pathPart))
  )
  // The mail points to APP_URL; the test opens the path on the app under test.
  const url = new URL(link)
  return `${url.pathname}${url.search}`
}

/** Waits for the latest e-mail sent to `address` and returns its HTML body. */
export function waitForMailHtml(address: string): Promise<string> {
  return waitForMail(address, 'an HTML body', (mail) => mail.HTML)
}
