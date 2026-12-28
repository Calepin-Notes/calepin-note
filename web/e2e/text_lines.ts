import type { Locator } from '@playwright/test'

/** Characters on the longest line of a wrapped paragraph, as the browser laid it out. */
export async function charactersPerLine(paragraph: Locator): Promise<number> {
  return paragraph.evaluate((element) => {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const lines = new Map<number, number>()
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange()
      for (let index = 0; index < (node.textContent ?? '').length; index += 1) {
        range.setStart(node, index)
        range.setEnd(node, index + 1)
        const top = range.getClientRects()[0]?.top
        if (top !== undefined) lines.set(Math.round(top), (lines.get(Math.round(top)) ?? 0) + 1)
      }
    }
    return Math.max(...lines.values())
  })
}

/** Words of the elements that are cut between two lines. */
export function cutWords(elements: Locator): Promise<string[]> {
  return elements.evaluateAll((found) =>
    found.flatMap((element) => {
      const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const cut: string[] = []
      while (text.nextNode()) {
        for (const word of (text.currentNode.textContent ?? '').matchAll(/\S+/g)) {
          const range = document.createRange()
          range.setStart(text.currentNode, word.index)
          range.setEnd(text.currentNode, word.index + word[0].length)
          if (range.getClientRects().length > 1) cut.push(word[0])
        }
      }
      return cut
    })
  )
}
