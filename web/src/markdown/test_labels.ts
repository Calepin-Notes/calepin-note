import type { GithubSnippetLabels } from './env'

/** GitHub snippet texts for the specs that build preview labels by hand. */
export const githubSnippetTestLabels: GithubSnippetLabels = {
  loading: 'Loading the code',
  truncated: 'First 200 lines only',
  open: 'Open on GitHub',
  errors: {
    not_found: 'Not found',
    too_large: 'Too large',
    network: 'Could not be loaded',
    offline: 'Not available offline',
  },
}
