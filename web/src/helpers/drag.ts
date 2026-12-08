import { brand } from '@calepin/shared/brand'

/** dataTransfer types of in-app drags (custom so other apps ignore them). */
export const dragTypes = {
  notes: `application/x-${brand.slug}-notes`,
  notebook: `application/x-${brand.slug}-notebook`,
} as const

export type DragKind = keyof typeof dragTypes

export function encodeDraggedIds(ids: readonly string[]): string {
  return JSON.stringify(ids)
}

/**
 * Ids carried by a drag; anything malformed yields an empty list.
 */
export function decodeDraggedIds(data: string): string[] {
  try {
    const value: unknown = JSON.parse(data)
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/**
 * Kind of an in-app drag from its dataTransfer types, if any.
 */
export function dragKindOf(types: readonly string[]): DragKind | null {
  if (types.includes(dragTypes.notebook)) return 'notebook'
  if (types.includes(dragTypes.notes)) return 'notes'
  return null
}
