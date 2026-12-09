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
