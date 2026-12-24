// Settings of `pnpm release` for this repository (scripts/release.mjs is shared
// by several repositories and is not edited here).

/** Pages of the legal notice, published in the image (docs/deploy.md §3). */
export const LEGAL_NOTICE_FILES = ['web/src/legal/fr/notice.md', 'web/src/legal/en/notice.md']

/** Placeholders left in a legal page (`[à compléter]`, `[… to be completed]`). */
export function legalPlaceholders(markdown) {
  return [...markdown.matchAll(/\[[^\]\n]*(?:à compléter|to be completed)[^\]\n]*\]/g)].map(([text]) => text)
}

/** Problem to report before a release, null when the legal notice is filled in. */
export function checkLegalNotice({ show }) {
  const unfinished = LEGAL_NOTICE_FILES.filter((file) => legalPlaceholders(show(file)).length > 0)
  if (unfinished.length === 0) return null
  return `The legal notice still holds placeholders (${unfinished.join(', ')}): fill it in through a pull request first.`
}

export default {
  /** Language of the notes of the GitHub release. */
  locale: 'en',
  /** What the tag starts, shown before the confirmation. */
  effect: 'Pushing the tag builds the image and the macOS app, deploys the server and publishes the release.',
  /** Workflow to follow once the tag is pushed. */
  workflow: 'release.yml',
  /** The workflow publishes the release, with the disk image, once the server is updated. */
  publishRelease: false,
  /** For a server that is not open to the public yet, the check can be skipped. */
  checks: [{ skipFlag: '--skip-legal-check', run: checkLegalNotice }],
}
