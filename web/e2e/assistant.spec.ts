import { expect, test, type Page, type Route } from '@playwright/test'
import { signIn, signUp } from './session'
import { openSettingsTab } from './settings'

/**
 * Inline AI assistant (SPEC §8.7, §9): set up in the settings with the
 * user's own key, kept on the device (the prompts, the provider and the
 * models follow the account); a selected passage, a preset or a
 * prompt, the proposal as ghost text, Tab to accept and Escape to drop it.
 * The provider is mocked: no test goes out on the network.
 */
let email: string

/** One account for the file (registration is rate limited). */
test.beforeAll(async ({ browser }) => {
  const page = await browser.newPage()
  email = await signUp(page, 'assistant')
  await page.close()
})

test.beforeEach(async ({ page }) => {
  await signIn(page, email, { goto: true })
  await expect(page.getByTestId('notebook-tree').getByText('Inbox')).toBeVisible()
})

const key = 'sk-ant-e2e-secret'
const panel = (page: Page) => page.getByTestId('note-panel')
const content = (page: Page) => panel(page).getByRole('textbox', { name: 'Content' })
const noteList = (page: Page) => page.getByTestId('note-list')
const section = (page: Page) => page.getByTestId('assistant-section')
const ghost = (page: Page) => page.getByTestId('assistant-ghost')
const prompt = (page: Page) => page.getByRole('dialog', { name: 'Edit the selection with AI' })
const proposal = (page: Page) => page.getByTestId('assistant-proposal')
const assistantButton = (page: Page) => page.getByRole('button', { name: 'Edit with AI' })

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
}

function sse(events: { event?: string; data: unknown }[]): string {
  return events
    .map(({ event, data }) => {
      const payload = typeof data === 'string' ? data : JSON.stringify(data)
      return `${event ? `event: ${event}\n` : ''}data: ${payload}\n\n`
    })
    .join('')
}

function anthropicBody(text: string, refusal?: string): string {
  const stop = refusal
    ? { stop_reason: 'refusal', stop_details: { type: 'refusal', category: null, explanation: refusal } }
    : { stop_reason: 'end_turn' }
  const usage = { input_tokens: 1, output_tokens: 1 }
  const message = { id: 'msg_e2e', type: 'message', role: 'assistant', model: 'm', content: [], usage }
  return sse([
    { event: 'message_start', data: { type: 'message_start', message } },
    {
      event: 'content_block_start',
      data: { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    },
    {
      event: 'content_block_delta',
      data: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    },
    { event: 'content_block_stop', data: { type: 'content_block_stop', index: 0 } },
    {
      event: 'message_delta',
      data: { type: 'message_delta', delta: { ...stop, stop_sequence: null }, usage },
    },
    { event: 'message_stop', data: { type: 'message_stop' } },
  ])
}

function openaiBody(text: string): string {
  return sse([
    { data: { choices: [{ delta: { content: text }, finish_reason: null }] } },
    { data: { choices: [{ delta: {}, finish_reason: 'stop' }] } },
    { data: '[DONE]' },
  ])
}

interface ProviderCall {
  authorization: string | undefined
  body: { model: string; system?: string; messages: { role: string; content: string }[] }
}

/** Answers the provider at `url` in place of the real one, and records what it was sent. */
async function mockProvider(
  page: Page,
  url: string,
  answer: (route: Route) => Promise<void>
): Promise<ProviderCall[]> {
  const calls: ProviderCall[] = []
  await page.route(url, async (route) => {
    const request = route.request()
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    calls.push({
      authorization: request.headers().authorization,
      body: request.postDataJSON() as ProviderCall['body'],
    })
    await answer(route)
  })
  return calls
}

const stream = (body: string) => (route: Route) =>
  route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'text/event-stream' }, body })

const mockAnthropic = (page: Page, text: string) =>
  mockProvider(page, 'https://api.anthropic.com/v1/messages', stream(anthropicBody(text)))

async function openSettings(page: Page): Promise<void> {
  await openSettingsTab(page, 'AI and agents')
  await expect(section(page)).toBeVisible()
}

/** Switches the assistant on with an Anthropic key, then goes back to the notes. */
async function setUpAssistant(page: Page): Promise<void> {
  await openSettings(page)
  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  // The account keeps the provider chosen by an earlier test of this file.
  await section(page).getByLabel('Provider').selectOption('anthropic')
  await section(page).getByLabel('API key').fill(key)
  await expect(page.getByTestId('assistant-status')).toHaveText('The assistant is ready.')
  await page.getByRole('link', { name: 'Back to notes' }).click()
}

async function createNote(page: Page, title: string, body: string): Promise<void> {
  await page.getByRole('button', { name: 'New note', exact: true }).click()
  await panel(page).getByRole('textbox', { name: 'Title' }).fill(title)
  await content(page).click()
  await page.keyboard.type(body)
}

async function selectAll(page: Page): Promise<void> {
  await content(page).press('ControlOrMeta+a')
}

/** Waits for the autosave, reloads and opens the note again. */
async function reopen(page: Page, title: string): Promise<void> {
  await expect(noteList(page).getByRole('button', { name: title })).toBeVisible()
  await expect(panel(page)).toHaveAttribute('data-saved', 'true')
  await page.reload()
  await noteList(page).getByRole('button', { name: title }).click()
}

test('the assistant is off by default: the editor offers nothing', async ({ page }) => {
  await createNote(page, 'Assistant off', 'teh cat')
  await selectAll(page)

  await expect(page.getByTestId('selection-toolbar')).toBeVisible()
  await expect(assistantButton(page)).toHaveCount(0)
  await content(page).press('ControlOrMeta+Alt+a')
  await expect(prompt(page)).toHaveCount(0)
})

test('the settings are kept on the device after a reload, and the key never goes to our server', async ({
  page,
}) => {
  const sentToServer: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) sentToServer.push(request.postData() ?? '')
  })
  await openSettings(page)
  await expect(page.getByTestId('assistant-status')).toHaveText('The assistant is off.')

  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  await expect(section(page)).toContainText("Your key is kept in this browser's storage")
  await section(page).getByLabel('API key').fill(key)
  await page.reload()

  await expect(section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' })).toBeChecked()
  await expect(section(page).getByLabel('API key')).toHaveValue(key)
  await expect(section(page).getByLabel('API key')).toHaveAttribute('type', 'password')
  await expect(page.getByTestId('assistant-status')).toHaveText('The assistant is ready.')
  expect(sentToServer.some((body) => body.includes(key))).toBe(false)
})

test('the prompts, the provider and the model follow the account; the key and the switch stay on the device', async ({
  page,
  browser,
}) => {
  await openSettings(page)
  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  await section(page).getByLabel('Provider').selectOption({ label: 'DeepSeek' })
  await section(page).getByLabel('API key').fill('sk-first-device')
  const recorded = page.waitForResponse(
    (response) => response.url().endsWith('/api/account') && response.request().method() === 'PATCH'
  )
  await section(page).getByLabel('Model').fill('deepseek-e2e')
  expect((await recorded).ok()).toBe(true)
  const pushed = page.waitForResponse(
    (response) => response.url().includes('/api/sync/push') && response.ok()
  )
  await section(page).getByRole('button', { name: 'New prompt' }).click()
  await section(page).getByLabel('Name').fill('Follows me')
  await section(page).getByLabel('Instruction').fill('Make it shorter.')
  await section(page).getByRole('button', { name: 'Save' }).click()
  await pushed

  const context = await browser.newContext()
  const second = await context.newPage()
  await signIn(second, email, { goto: true })
  await openSettings(second)

  const enabled = section(second).getByRole('checkbox', { name: 'Turn on the AI assistant' })
  await expect(enabled).not.toBeChecked()
  await enabled.check()
  await expect(section(second).getByLabel('Provider')).toHaveValue('deepseek')
  await expect(section(second).getByLabel('Model')).toHaveValue('deepseek-e2e')
  await expect(section(second).getByLabel('API key')).toHaveValue('')
  await expect(second.getByTestId('assistant-prompt-row').filter({ hasText: 'Follows me' })).toBeVisible()
  await second.reload()
  await expect(section(second).getByLabel('Model')).toHaveValue('deepseek-e2e')
  await expect(second.getByTestId('assistant-prompt-row').filter({ hasText: 'Follows me' })).toBeVisible()
  await context.close()
})

test('a custom address changed on another device is called only once confirmed', async ({
  page,
  browser,
}) => {
  const recorded = (on: Page) =>
    on.waitForResponse(
      (response) => response.url().endsWith('/api/account') && response.request().method() === 'PATCH'
    )
  const context = await browser.newContext()
  const second = await context.newPage()
  await signIn(second, email, { goto: true })
  await openSettings(second)
  await section(second).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  await section(second).getByLabel('Provider').selectOption('custom')
  await section(second).getByLabel('Model').fill('local-model')
  const typedHere = recorded(second)
  await section(second).getByLabel('API address').fill('https://old.example.test/v1')
  expect((await typedHere).ok()).toBe(true)
  await section(second).getByLabel('API key').fill('sk-second-device')
  await expect(second.getByTestId('assistant-status')).toHaveText('The assistant is ready.')

  await openSettings(page)
  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  const typedElsewhere = recorded(page)
  await section(page).getByLabel('API address').fill('https://llm.example.test/v2')
  expect((await typedElsewhere).ok()).toBe(true)

  const outside: string[] = []
  await second.route('https://*.example.test/**', (route) => {
    outside.push(route.request().url())
    return route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: cors })
      : stream(openaiBody('Confirmed'))(route)
  })
  await second.reload()
  const notice = second.getByTestId('assistant-confirm-address')
  await expect(notice).toContainText('https://llm.example.test/v2')
  await second.getByRole('link', { name: 'Back to notes' }).click()
  await createNote(second, 'Assistant address', 'some text')
  await selectAll(second)
  await expect(second.getByTestId('selection-toolbar')).toBeVisible()
  await expect(assistantButton(second)).toHaveCount(0)
  expect(outside).toEqual([])

  await openSettings(second)
  await notice.getByRole('button', { name: 'Use this address' }).click()
  await expect(notice).toHaveCount(0)
  await second.reload()
  await expect(second.getByTestId('assistant-status')).toHaveText('The assistant is ready.')
  await second.getByRole('link', { name: 'Back to notes' }).click()
  await noteList(second).getByRole('button', { name: 'Assistant address' }).click()
  await selectAll(second)
  await assistantButton(second).click()
  await prompt(second).getByLabel('Describe the change').fill('Rewrite.')
  await prompt(second).getByRole('button', { name: 'Propose' }).click()
  await expect(ghost(second)).toHaveText('Confirmed')
  expect(new Set(outside)).toEqual(new Set(['https://llm.example.test/v2/chat/completions']))
  await context.close()
})

test('a preset proposes a change as ghost text, Tab replaces the passage and the note keeps it', async ({
  page,
}) => {
  const calls = await mockAnthropic(page, 'The cat sat.')
  await setUpAssistant(page)
  await createNote(page, 'Assistant accept', 'teh cat sat')
  await selectAll(page)

  await assistantButton(page).click()
  await prompt(page).getByRole('button', { name: 'Fix spelling and grammar' }).click()

  await expect(ghost(page)).toHaveText('The cat sat.')
  await expect(proposal(page)).toContainText('Proposal ready. Tab accepts it, Esc drops it.')
  await expect(content(page)).toContainText('teh cat sat')
  expect(calls).toHaveLength(1)
  expect(calls[0]?.authorization).toBe(`Bearer ${key}`)
  expect(calls[0]?.body.model).toBe('claude-opus-5-5')
  expect(calls[0]?.body.messages[0]?.content).toContain('Note title: Assistant accept')
  expect(calls[0]?.body.messages[0]?.content).toContain('<passage>\nteh cat sat\n</passage>')
  expect(calls[0]?.body.messages[0]?.content).toContain('Fix the spelling, grammar and punctuation.')

  await page.keyboard.press('Tab')

  await expect(ghost(page)).toHaveCount(0)
  await expect(content(page)).toHaveText('The cat sat.')
  await reopen(page, 'Assistant accept')
  await expect(content(page)).toHaveText('The cat sat.')
})

test('the shortcut opens the prompt, a typed instruction is sent, and Escape drops the proposal', async ({
  page,
}) => {
  const calls = await mockAnthropic(page, 'SOMETHING ELSE')
  await setUpAssistant(page)
  await createNote(page, 'Assistant dismiss', 'keep me')
  await selectAll(page)

  await content(page).press('ControlOrMeta+Alt+a')
  await expect(prompt(page).getByLabel('Describe the change')).toBeFocused()
  await page.keyboard.type('Shout it')
  await page.keyboard.press('Enter')
  await expect(ghost(page)).toHaveText('SOMETHING ELSE')
  await page.keyboard.press('Escape')

  await expect(ghost(page)).toHaveCount(0)
  await expect(proposal(page)).toHaveCount(0)
  await expect(content(page)).toHaveText('keep me')
  expect(calls[0]?.body.messages[0]?.content).toContain('<instruction>\nShout it\n</instruction>')
  await reopen(page, 'Assistant dismiss')
  await expect(content(page)).toHaveText('keep me')
})

test('Escape in the prompt closes it without calling the provider', async ({ page }) => {
  const calls = await mockAnthropic(page, 'unused')
  await setUpAssistant(page)
  await createNote(page, 'Assistant cancel', 'some text')
  await selectAll(page)
  await assistantButton(page).click()

  await page.keyboard.press('Escape')

  await expect(prompt(page)).toHaveCount(0)
  await expect(content(page)).toBeFocused()
  expect(calls).toHaveLength(0)
})

test('a prompt of the user, with any other OpenAI-compatible service, is offered and applied with the button', async ({
  page,
}) => {
  const calls = await mockProvider(
    page,
    'https://llm.example.test/v1/chat/completions',
    stream(openaiBody('Hello world'))
  )
  await openSettings(page)
  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  await section(page).getByLabel('Provider').selectOption({ label: 'Other (OpenAI-compatible)' })
  await expect(page.getByTestId('assistant-cors-hint')).toHaveText(
    'The service must accept calls made from a browser (CORS). The desktop app reaches it either way.'
  )
  await section(page).getByLabel('API address').fill('https://llm.example.test/v1')
  await section(page).getByLabel('Model').fill('local-model')
  await section(page).getByRole('button', { name: 'New prompt' }).click()
  await section(page).getByLabel('Name').fill('To English')
  await section(page).getByLabel('Instruction').fill('Translate into English.')
  await section(page).getByRole('button', { name: 'Save' }).click()
  await expect(page.getByTestId('assistant-prompt-row').filter({ hasText: 'To English' })).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('assistant-prompt-row').filter({ hasText: 'To English' })).toBeVisible()
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await createNote(page, 'Assistant custom', 'Bonjour le monde')
  await selectAll(page)

  await assistantButton(page).click()
  await prompt(page).getByRole('button', { name: 'To English' }).click()
  await expect(ghost(page)).toHaveText('Hello world')
  await proposal(page).getByRole('button', { name: 'Accept' }).click()

  await expect(content(page)).toHaveText('Hello world')
  expect(calls[0]?.authorization).toBeUndefined()
  expect(calls[0]?.body.model).toBe('local-model')
  expect(calls[0]?.body.messages[1]?.content).toContain('Translate into English.')
})

test('a provider chosen by name is called at its own address with its own key', async ({ page }) => {
  const calls = await mockProvider(
    page,
    'https://api.mistral.ai/v1/chat/completions',
    stream(openaiBody('Bonjour'))
  )
  await openSettings(page)
  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  await section(page).getByLabel('Provider').selectOption({ label: 'Mistral' })
  await expect(page.getByTestId('assistant-endpoint')).toHaveText('API address: https://api.mistral.ai/v1')
  await section(page).getByLabel('Model').fill('mistral-small-latest')
  await expect(page.getByTestId('assistant-status')).toHaveAttribute('data-status', 'incomplete')
  await section(page).getByLabel('API key').fill('sk-mistral-e2e')
  await expect(page.getByTestId('assistant-status')).toHaveText('The assistant is ready.')
  await page.reload()
  await expect(section(page).getByLabel('Provider')).toHaveValue('mistral')
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await createNote(page, 'Assistant named provider', 'Hello')
  await selectAll(page)

  await assistantButton(page).click()
  await prompt(page).getByLabel('Describe the change').fill('Translate into French.')
  await prompt(page).getByRole('button', { name: 'Propose' }).click()
  await expect(ghost(page)).toHaveText('Bonjour')
  await page.keyboard.press('Tab')

  await expect(content(page)).toHaveText('Bonjour')
  expect(calls[0]?.authorization).toBe('Bearer sk-mistral-e2e')
  expect(calls[0]?.body.model).toBe('mistral-small-latest')
})

test('a provider that cannot be reached from the browser says so and leaves the note alone', async ({
  page,
}) => {
  await page.route('https://api.groq.com/openai/v1/chat/completions', (route) => route.abort())
  await openSettings(page)
  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).check()
  await section(page).getByLabel('Provider').selectOption({ label: 'Groq' })
  await section(page).getByLabel('Model').fill('some-model')
  await section(page).getByLabel('API key').fill('gsk-e2e')
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await createNote(page, 'Assistant unreachable', 'some text')
  await selectAll(page)

  await assistantButton(page).click()
  await prompt(page).getByLabel('Describe the change').fill('Shorten.')
  await prompt(page).getByRole('button', { name: 'Propose' }).click()

  await expect(page.getByTestId('assistant-error')).toContainText(
    'Some services refuse calls made from a browser: the desktop app can reach them.'
  )
  await expect(content(page)).toHaveText('some text')
})

test('a key refused by the provider is reported and the note is left alone', async ({ page }) => {
  const error = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }
  await mockProvider(page, 'https://api.anthropic.com/v1/messages', (route) =>
    route.fulfill({
      status: 401,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify(error),
    })
  )
  await setUpAssistant(page)
  await createNote(page, 'Assistant error', 'some text')
  await selectAll(page)

  await assistantButton(page).click()
  await prompt(page).getByRole('button', { name: 'Summarize' }).click()

  await expect(page.getByTestId('assistant-error')).toContainText(
    'The AI provider refused the key. Check it in the settings.'
  )
  await expect(ghost(page)).toHaveCount(0)
  await expect(content(page)).toHaveText('some text')
})

test('the settings list the models of the provider, test the key, and keep the model picked', async ({
  page,
}) => {
  const models = ['claude-e2e-a', 'claude-e2e-b'].map((id) => ({ id, type: 'model', display_name: id }))
  const asked: (string | undefined)[] = []
  let accepted = false
  await page.route('https://api.anthropic.com/v1/models**', (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    asked.push(route.request().headers().authorization)
    const refused = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }
    return accepted
      ? route.fulfill({ headers: cors, json: { data: models, has_more: false } })
      : route.fulfill({ status: 401, headers: cors, json: refused })
  })
  await setUpAssistant(page)
  await openSettings(page)
  const answer = page.getByTestId('assistant-check-answer')
  expect(asked).toEqual([])

  await section(page).getByRole('button', { name: 'Test the key' }).click()
  await expect(answer).toHaveText('The AI provider refused the key. Check it in the settings.')
  accepted = true
  await section(page).getByRole('button', { name: 'Test the key' }).click()
  await expect(answer).toHaveText('The key works.')
  await section(page).getByRole('button', { name: 'Show the models' }).click()
  await expect(answer).toHaveText('2 models available.')
  await section(page).getByRole('button', { name: 'Models of the provider' }).click()
  await page.getByRole('option', { name: 'claude-e2e-b' }).click()

  await expect(section(page).getByRole('textbox', { name: 'Model' })).toHaveValue('claude-e2e-b')
  await page.reload()
  await expect(section(page).getByRole('textbox', { name: 'Model' })).toHaveValue('claude-e2e-b')
  expect(new Set(asked)).toEqual(new Set([`Bearer ${key}`]))
})

test('a request that failed is sent again and its proposal is applied', async ({ page }) => {
  let attempts = 0
  const calls = await mockProvider(page, 'https://api.anthropic.com/v1/messages', (route) => {
    attempts += 1
    if (attempts > 1) return stream(anthropicBody('the cat'))(route)
    const error = { type: 'error', error: { type: 'invalid_request_error', message: 'model: gone' } }
    return route.fulfill({ status: 400, headers: cors, json: error })
  })
  await setUpAssistant(page)
  await createNote(page, 'Assistant retry', 'teh cat')
  await selectAll(page)
  await assistantButton(page).click()
  await prompt(page).getByRole('button', { name: 'Summarize' }).click()
  await expect(page.getByTestId('assistant-error')).toContainText('model: gone')

  await page.getByTestId('assistant-error').getByRole('button', { name: 'Try again' }).click()
  await expect(proposal(page)).toContainText('Accept')
  await page.keyboard.press('Tab')

  await expect(content(page)).toHaveText('the cat')
  expect(calls).toHaveLength(2)
  expect(calls[1]?.body.messages).toEqual(calls[0]?.body.messages)
  await reopen(page, 'Assistant retry')
  await expect(content(page)).toHaveText('the cat')
})

test('a refusal is shown in the words of the provider, and no other model is asked', async ({ page }) => {
  const calls = await mockProvider(
    page,
    'https://api.anthropic.com/v1/messages',
    stream(anthropicBody('', 'This request goes against the usage policy.'))
  )
  await setUpAssistant(page)
  await createNote(page, 'Assistant refusal', 'some text')
  await selectAll(page)

  await assistantButton(page).click()
  await prompt(page).getByRole('button', { name: 'Summarize' }).click()

  await expect(page.getByTestId('assistant-error')).toContainText(
    'The AI provider declined this request. (This request goes against the usage policy.)'
  )
  await expect(content(page)).toHaveText('some text')
  expect(calls).toHaveLength(1)
  expect(calls[0]?.body).not.toHaveProperty('fallbacks')
})

test.describe('on a phone', () => {
  test.use({ hasTouch: true, isMobile: true })

  test('the error stays clear of the edit bar, and the request is sent again', async ({ page }) => {
    let attempts = 0
    await mockProvider(page, 'https://api.anthropic.com/v1/messages', (route) => {
      attempts += 1
      if (attempts > 1) return stream(anthropicBody('shorter'))(route)
      const error = { type: 'error', error: { type: 'invalid_request_error', message: 'model: gone' } }
      return route.fulfill({ status: 400, headers: cors, json: error })
    })
    await setUpAssistant(page)
    await createNote(page, 'Assistant phone', 'some text')
    await expect(panel(page)).toHaveAttribute('data-saved', 'true')
    await page.setViewportSize({ width: 390, height: 700 })
    await page.getByRole('button', { name: 'All notes' }).tap()
    await noteList(page).getByRole('button', { name: 'Assistant phone' }).tap()
    await content(page).tap()
    await selectAll(page)
    await assistantButton(page).click()
    await prompt(page).getByRole('button', { name: 'Summarize' }).click()

    await page.getByTestId('assistant-error').getByRole('button', { name: 'Try again' }).click()

    await expect(ghost(page)).toHaveText('shorter')
  })
})

test('switching the assistant off removes it from the editor', async ({ page }) => {
  await setUpAssistant(page)
  await createNote(page, 'Assistant switch', 'some text')
  await selectAll(page)
  await expect(assistantButton(page)).toBeVisible()

  await openSettings(page)
  await section(page).getByRole('checkbox', { name: 'Turn on the AI assistant' }).uncheck()
  await page.getByRole('link', { name: 'Back to notes' }).click()
  await noteList(page).getByRole('button', { name: 'Assistant switch' }).click()
  await content(page).click()
  await selectAll(page)

  await expect(page.getByTestId('selection-toolbar')).toBeVisible()
  await expect(assistantButton(page)).toHaveCount(0)
})
