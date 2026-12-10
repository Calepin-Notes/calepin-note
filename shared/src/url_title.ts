/**
 * Contract of the page title lookup (SPEC §8.2): the editor pastes a URL,
 * inserts the link at once and asks the server for the title of the page in
 * the background. The server never stores nor logs the URL.
 */

/** Longest URL the server accepts to look up (characters). */
export const maxUrlTitleUrlLength = 2048

/** Titles are cut to this length (characters) before they are returned. */
export const maxUrlTitleLength = 300

/** Body of `POST /api/url-title`. Only `http:` and `https:` URLs are accepted. */
export interface UrlTitleRequest {
  url: string
}

/**
 * Answer of `POST /api/url-title`. `title` is `null` whenever the page could
 * not be read (unreachable, refused address, not HTML, no title): the client
 * then keeps the link without a title.
 */
export interface UrlTitleResponse {
  title: string | null
}
