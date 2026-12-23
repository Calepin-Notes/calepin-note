import { agentRulesSnippet, mcpConnectSnippets } from '@calepin/shared'
import { brand } from '@calepin/shared/brand'
import type { Locale } from '../links'

/** Stands for the secret of a token, shown once by the app. */
const secret = 'cpn_…'
const notebookId = '0190a4b2-7c1e-7f3a-9d52-3b8e6f1c2a40'

/** The connection commands exactly as the app gives them, for the production server. */
export const connectExamples = mcpConnectSnippets({ origin: `https://${brand.appDomain}`, secret })

/** The rule the settings write for a project notebook. */
export function ruleExample(notebook: string, locale: Locale): string {
  return agentRulesSnippet({ notebook, notebookId, locale })
}

/** A note created by a script through the local server of the desktop app (desktop/README.md). */
export function scriptExample(note: { title: string; tag: string }): string {
  return [
    'curl -X POST http://127.0.0.1:46110/v1/notes \\',
    '  -H "Authorization: Bearer $TOKEN" \\',
    `  -d '${JSON.stringify({ title: note.title, tags: [note.tag] })}'`,
  ].join('\n')
}
