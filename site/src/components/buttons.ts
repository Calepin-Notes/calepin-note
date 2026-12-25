/** Classes of the call-to-action links, shared by the pages. */
export const button =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-pill px-6 text-base font-semibold transition-colors'
export const primaryButton = `${button} bg-coral-deep text-cream hover:bg-cocoa`
export const secondaryButton = `${button} border-2 border-outline bg-cream text-cocoa hover:bg-butter`
/** On the coral band closing a page. */
export const invertedButton = `${button} bg-cream text-cocoa hover:bg-butter`
export const invertedOutlineButton = `${button} border-2 border-cream text-cream hover:bg-cream hover:text-cocoa`

/** Backgrounds taken in turn by the items of a list. */
export const pastels = ['bg-mint', 'bg-lavender', 'bg-rose', 'bg-sun']

/** The Mac app, offered next to the sign-up: of no use on a phone. */
export const notOnPhones = 'max-sm:hidden'
