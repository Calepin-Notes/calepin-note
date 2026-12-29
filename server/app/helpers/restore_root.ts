import { realpath } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path'

/** Whether `path` is `ancestor` itself or lies under it. */
export function isWithin(path: string, ancestor: string): boolean {
  const fromAncestor = relative(ancestor, path)
  // `..foo` is a child named `..foo`, not a way up: only `..` and `../…` leave.
  const leaves = fromAncestor === '..' || fromAncestor.startsWith(`..${sep}`)
  return !leaves && !isAbsolute(fromAncestor)
}

/**
 * The absolute path `path` stands for once its symbolic links are followed.
 * A path that does not exist yet keeps its missing segments as written, on
 * top of the real path of its nearest existing ancestor.
 */
export async function resolveRealPath(path: string): Promise<string> {
  const absolute = resolve(path)
  try {
    return await realpath(absolute)
  } catch {
    const parent = dirname(absolute)
    if (parent === absolute) return absolute
    return join(await resolveRealPath(parent), basename(absolute))
  }
}

/**
 * Whether a restore must refuse to empty `root`: the filesystem root, or a
 * directory that is one of the `protectedPaths` or one of their ancestors
 * (the app's own directory, the local backups). Emptying it would erase the
 * app or every backup, not attachment files.
 *
 * Paths are compared as given: resolve symbolic links first with
 * `resolveRealPath`. The comparison is case-sensitive, so on a
 * case-insensitive filesystem (macOS APFS by default) a root spelled with
 * other letter cases escapes it. A directory inside the app stays allowed:
 * the default root (`storage/attachments`) is one.
 */
export function isUnsafeRestoreRoot(root: string, protectedPaths: string[]): boolean {
  const target = resolve(root)
  if (target === parse(target).root) return true
  return protectedPaths.some((path) => isWithin(resolve(path), target))
}
