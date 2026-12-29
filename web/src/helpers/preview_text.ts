import { findMatches } from './text_search'

/**
 * Text of the rendered note as a reader sees it, for the searches in the
 * preview (SPEC §8.3, §8.5): the text nodes of a block are read as one
 * text, so a phrase cut by bold, a link or colored code is found whole.
 */
export interface TextBlock {
  nodes: readonly Text[]
  /** Index in `text` where each node starts. */
  starts: readonly number[]
  text: string
}

/** KaTeX's MathML copy is for screen readers only: matches there would be invisible. */
const hiddenText = '.katex-mathml'

/**
 * Elements whose text stands on its own: two of them side by side never
 * form one phrase. A formula, a label of a diagram and each part of a code
 * block's header count as blocks.
 */
const blockElements = [
  'address,article,aside,blockquote,caption,center,dd,details,dialog,div,dl,dt,fieldset,figcaption,figure',
  'footer,h1,h2,h3,h4,h5,h6,header,hgroup,legend,li,main,menu,nav,ol,p,pre,section,summary,table,tbody',
  'td,tfoot,th,thead,tr,ul',
  'button,style,svg,svg text,.katex,.code-block-header > *',
].join(',')

/**
 * Blocks of text under `root`, in document order. Only neighbours are
 * joined: the text before and after a nested block makes two blocks.
 */
export function textBlocks(root: Element): TextBlock[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  const runs: { owner: Element; nodes: Text[] }[] = []
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest(hiddenText)) continue
    const owner = node.parentElement?.closest(blockElements) ?? root
    const run = runs.at(-1)
    if (run?.owner === owner) run.nodes.push(node as Text)
    else runs.push({ owner, nodes: [node as Text] })
  }
  return runs.map(({ nodes }) => textBlock(nodes))
}

function textBlock(nodes: readonly Text[]): TextBlock {
  let length = 0
  const starts = nodes.map((node) => {
    const start = length
    length += node.length
    return start
  })
  return { nodes, starts, text: nodes.map((node) => node.data).join('') }
}

/**
 * Ranges of the matches of one block. They come in order, so each one is
 * looked for from the node the one before ended in: linear, whatever the
 * number of nodes (a long code block has thousands).
 */
function blockRanges({ nodes, starts, text }: TextBlock, query: string): Range[] {
  let index = 0
  const place = (offset: number): [Text, number] => {
    while ((starts[index + 1] ?? Infinity) <= offset) index += 1
    return [nodes[index] as Text, offset - (starts[index] ?? 0)]
  }
  return findMatches(text, query).map(({ start, end }) => {
    const range = document.createRange()
    range.setStart(...place(start))
    // From the last character: a match ending with a node does not reach into the next one.
    const [node, offset] = place(end - 1)
    range.setEnd(node, offset + 1)
    return range
  })
}

/** One range per match, in document order; it may start in a text node and end in another. */
export function matchRanges(blocks: readonly TextBlock[], query: string): Range[] {
  return blocks.flatMap((block) => blockRanges(block, query))
}
