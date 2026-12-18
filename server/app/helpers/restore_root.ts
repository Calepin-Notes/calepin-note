import { isAbsolute, parse, relative, resolve } from 'node:path'

/** Whether `path` is `ancestor` itself or lies under it. */
function isWithin(path: string, ancestor: string): boolean {
  const fromAncestor = relative(ancestor, path)
  return fromAncestor === '' || (!fromAncestor.startsWith('..') && !isAbsolute(fromAncestor))
}

/**
 * Whether a restore must refuse to empty `root`: the filesystem root, or a
 * directory that is one of the `protectedPaths` or one of their ancestors
 * (the app's own directory, the local backups). Emptying it would erase the
 * app or every backup, not attachment files.
 *
 * Paths are compared as written, symbolic links are not followed. A
 * directory inside the app stays allowed: the default root
 * (`storage/attachments`) is one.
 */
export function isUnsafeRestoreRoot(root: string, protectedPaths: string[]): boolean {
  const target = resolve(root)
  if (target === parse(target).root) return true
  return protectedPaths.some((path) => isWithin(resolve(path), target))
}
