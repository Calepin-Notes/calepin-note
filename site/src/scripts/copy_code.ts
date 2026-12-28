/**
 * The copy buttons of the code blocks: the only script of the site, served as
 * a file (the Content-Security-Policy allows nothing inline). The buttons are
 * `hidden` in the page: without this script, none is shown and the code can
 * still be selected.
 */
const noticeMs = 2000

function select(element: Element): void {
  const selection = window.getSelection()
  selection?.selectAllChildren(element)
}

for (const block of document.querySelectorAll('[data-code-block]')) {
  const code = block.querySelector('code')
  const button = block.querySelector<HTMLButtonElement>('[data-copy]')
  const label = block.querySelector('[data-copy-label]')
  const status = block.querySelector('[role="status"]')
  if (!code || !button || !label || !status) continue

  const { copy = '', copied = '', failed = '' } = button.dataset
  let timer: number | undefined

  const announce = (text: string, done: boolean): void => {
    label.textContent = text
    status.textContent = text
    button.toggleAttribute('data-done', done)
    window.clearTimeout(timer)
    timer = window.setTimeout(() => {
      label.textContent = copy
      status.textContent = ''
      button.removeAttribute('data-done')
    }, noticeMs)
  }

  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code.textContent ?? '')
      announce(copied, true)
    } catch {
      // Clipboard refused by the browser: the code is selected, one shortcut away.
      select(code)
      announce(failed, false)
    }
  })
  button.hidden = false
}
