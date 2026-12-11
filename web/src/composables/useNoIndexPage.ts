import { onScopeDispose, watch, type Ref } from 'vue'

const robotsName = 'robots'
export const noIndexContent = 'noindex, nofollow'

/**
 * Head of a page search engines must not list (the public page of a
 * shared note): `<meta name="robots" content="noindex, nofollow">` while
 * the calling scope lives, and the document title following `title`
 * (`null` keeps the app's). Leaving the page puts both back.
 */
export function useNoIndexPage(title: Ref<string | null>): void {
  const initialTitle = document.title
  const meta = document.createElement('meta')
  meta.name = robotsName
  meta.content = noIndexContent
  document.head.append(meta)

  watch(title, (next) => (document.title = next ?? initialTitle), { immediate: true })

  onScopeDispose(() => {
    meta.remove()
    document.title = initialTitle
  })
}
