import { computed } from 'vue'
import { defineStore } from 'pinia'
import type { Tag } from '@calepin/shared'
import type { PastelToken } from '@calepin/shared/brand'
import { buildNoteTag, buildTag, touch } from '@/helpers/entities'
import { nowIso } from '@/helpers/clock'
import { removeTag } from '@/helpers/library_changes'
import { pastelForId } from '@/helpers/pastel'
import { cleanTagName, findTagByName, tagKey } from '@/helpers/tags'
import { useLibraryStore } from './library'

/**
 * Tags: unlimited per note, unique name per user (case-insensitive).
 */
export const useTagsStore = defineStore('tags', () => {
  const library = useLibraryStore()

  const all = computed(() => library.tags.toSorted((a, b) => a.name.localeCompare(b.name)))
  const byId = computed(() => new Map(all.value.map((tag) => [tag.id, tag])))
  const tagIdsByNote = computed(
    () =>
      new Map(
        [...Map.groupBy(library.noteTags, (link) => link.note_id)].map(([noteId, links]) => [
          noteId,
          new Set(links.map((link) => link.tag_id)),
        ])
      )
  )

  function tagsOf(noteId: string): Tag[] {
    return [...(tagIdsByNote.value.get(noteId) ?? [])]
      .map((id) => byId.value.get(id))
      .filter((tag): tag is Tag => tag !== undefined)
      .toSorted((a, b) => a.name.localeCompare(b.name))
  }

  /**
   * Adds a tag (found by name or created with a pastel) to the notes that
   * don't have it yet.
   */
  async function addToNotes(noteIds: readonly string[], name: string): Promise<Tag | null> {
    if (tagKey(name) === '') return null
    const fresh = buildTag(library.newContext(), cleanTagName(name), 'mint')
    return library.transact(async (tx) => {
      const existing = findTagByName(await tx.all('tags'), name)
      const tag = existing ?? { ...fresh, color: pastelForId(fresh.id) }
      const linked = new Set((await tx.linksBy('tag_id', [tag.id])).map((link) => link.note_id))
      // Notes deleted meanwhile (another tab) get no link.
      const liveNoteIds = (await tx.getMany('notes', noteIds)).map((note) => note.id)
      const links = liveNoteIds
        .filter((noteId) => !linked.has(noteId))
        .map((noteId) => buildNoteTag(library.newContext(), noteId, tag.id))
      await tx.put([
        ...(existing ? [] : [{ entity: 'tags' as const, record: tag }]),
        ...links.map((record) => ({ entity: 'note_tags' as const, record })),
      ])
      return tag
    })
  }

  async function removeFromNote(noteId: string, tagId: string): Promise<void> {
    await library.transact(async (tx) => {
      const now = nowIso()
      const links = (await tx.linksBy('note_id', [noteId])).filter((link) => link.tag_id === tagId)
      await tx.put(
        links.map((link) => ({ entity: 'note_tags' as const, record: touch(link, { deleted_at: now }, now) }))
      )
    })
  }

  /**
   * Changes the name and color of a tag; returns false, changing neither,
   * when another tag already has that name.
   */
  async function edit(id: string, { name, color }: { name: string; color: PastelToken }): Promise<boolean> {
    if (tagKey(name) === '') return false
    return library.transact(async (tx) => {
      const tag = await tx.get('tags', id)
      const clash = findTagByName(await tx.all('tags'), name)
      if (!tag || (clash && clash.id !== id)) return false
      await tx.put([{ entity: 'tags', record: touch(tag, { name: cleanTagName(name), color }, nowIso()) }])
      return true
    })
  }

  async function remove(id: string): Promise<void> {
    await library.transact(async (tx) => {
      const tag = await tx.get('tags', id)
      if (!tag) return
      const removal = removeTag(tag, await tx.linksBy('tag_id', [id]), nowIso())
      await tx.put([
        { entity: 'tags', record: removal.tag },
        ...removal.noteTags.map((record) => ({ entity: 'note_tags' as const, record })),
      ])
    })
  }

  return { all, byId, tagIdsByNote, tagsOf, addToNotes, removeFromNote, edit, remove }
})
