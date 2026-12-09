/**
 * Whether the signed-in user (`undefined` when signed out) may subscribe to
 * the channel of `channelUserId`: their own channel only.
 */
export function canSubscribeToUserChannel(
  signedInUserId: string | undefined,
  channelUserId: string
): boolean {
  return signedInUserId !== undefined && signedInUserId === channelUserId
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * The client tab named by the `X-Sync-Client` header of a push, echoed as
 * the `origin` of the `changed` signal; `undefined` when the header is
 * missing or not a UUID (the signal then goes out without origin).
 */
export function syncClientOrigin(header: string | undefined): string | undefined {
  const value = header?.trim().toLowerCase()
  return value && uuidPattern.test(value) ? value : undefined
}
