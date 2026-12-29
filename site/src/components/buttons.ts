/** Classes of the call-to-action links, shared by the pages. */
export const button =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-pill px-6 text-base font-semibold transition-colors'
export const primaryButton = `${button} bg-accent-strong text-page hover:bg-ink`
export const secondaryButton = `${button} border-2 border-line bg-page text-ink hover:bg-surface-muted`
/** On the accent band closing a page. */
export const invertedButton = `${button} bg-page text-ink hover:bg-surface-muted`
export const invertedOutlineButton = `${button} border-2 border-page text-page hover:bg-page hover:text-ink`

/** Backgrounds taken in turn by the items of a list. */
export const pastels = ['bg-mint', 'bg-lavender', 'bg-rose', 'bg-sun']

/** The Mac app, offered next to the sign-up: of no use on a phone. */
export const notOnPhones = 'max-sm:hidden'
