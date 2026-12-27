/** `X.Y.Z`, without a leading `v`: the numbers of the release tags. */
const versionPattern = /^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/;

/** Longest version accepted, for the database column. */
export const maxAppVersionLength = 17;

export function isAppVersion(value: unknown): value is string {
  return typeof value === "string" && versionPattern.test(value);
}

/** Negative when `left` is older than `right`, 0 when they are the same version. */
export function compareAppVersions(left: string, right: string): number {
  const rightParts = right.split(".").map(Number);
  const differences = left
    .split(".")
    .map((part, index) => Number(part) - (rightParts[index] ?? 0));
  return differences.find((difference) => difference !== 0) ?? 0;
}

/** The newer of two versions, either of which may be unknown. */
export function latestAppVersion(
  left: string | null,
  right: string | null,
): string | null {
  if (left === null || right === null) return left ?? right;
  return compareAppVersions(left, right) >= 0 ? left : right;
}
