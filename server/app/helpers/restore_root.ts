import { isAbsolute, parse, relative, resolve } from 'node:path'

/**
 * Whether a restore must refuse to empty `root`: the filesystem root, the
 * app's own directory or one of its ancestors. Emptying any of them would
 * erase the app itself (its code and `node_modules`), not attachment files.
 */
export function isUnsafeRestoreRoot(root: string, appRoot: string): boolean {
  const target = resolve(root)
  if (target === parse(target).root) return true
  const fromTarget = relative(target, resolve(appRoot))
  return fromTarget === '' || (!fromTarget.startsWith('..') && !isAbsolute(fromTarget))
}
