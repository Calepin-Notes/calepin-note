import type { GithubSnippetLabels, PreviewLabels } from './env'

/** GitHub snippet texts for the specs that build preview labels by hand. */
export const githubSnippetTestLabels: GithubSnippetLabels = {
  loading: 'Loading the code',
  truncated: 'First 200 lines only',
  open: 'Open on GitHub',
  errors: {
    not_found: 'Not found',
    too_large: 'Too large',
    binary: 'Binary file',
    network: 'Could not be loaded',
    offline: 'Not available offline',
  },
}

/** Every preview label, for the specs that only need some. */
export const previewTestLabels: PreviewLabels = {
  copy: 'Copy',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  resetZoom: 'Reset',
  fullscreen: 'Full screen',
  diagram: 'Diagram',
  openImage: 'Open image',
  alerts: { note: 'Note', tip: 'Tip', important: 'Important', warning: 'Warning', caution: 'Caution' },
  githubSnippet: githubSnippetTestLabels,
}
