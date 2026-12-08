import type { Note, NoteTag, Notebook, Tag } from "../entities.js";
import { claimName, safeFileName } from "./export_names.js";

/**
 * Layout of an export archive (SPEC §7, §8.8): one folder per notebook,
 * nested like the notebook tree, one file per note that is neither deleted
 * nor in the trash. Notes whose notebook is gone are kept at the top level
 * of a full export: the archive is a safety net and loses nothing.
 */
export interface ExportLibrary {
  notebooks: readonly Notebook[];
  notes: readonly Note[];
  tags: readonly Tag[];
  noteTags: readonly NoteTag[];
}

export interface ExportLayoutOptions {
  /** File extension with its dot (`.md`, `.html`). */
  extension: string;
  /** Export only this notebook and its sub-notebooks (its folder at the top). */
  rootNotebookId?: string | null;
}

export interface ExportFile {
  /** Path inside the archive, folders joined by « / ». */
  path: string;
  note: Note;
  /**
   * Notebook path from the top level, one name per item (`["Work",
   * "Projects"]`), empty when the notebook is gone. Names are never joined:
   * a notebook named « A / B » (`["A / B"]`) and sub-notebook « B » of « A »
   * (`["A", "B"]`) stay distinct. Written as a YAML list in the front matter.
   */
  notebook: string[];
  /** Tag names, sorted. */
  tags: string[];
}

export interface ExportLayout {
  /** Every folder path, parents before children (empty notebooks included). */
  folders: string[];
  files: ExportFile[];
}

interface Folder {
  id: string;
  path: string;
  /** Notebook names from the top level down to this one. */
  names: string[];
}

const isLive = <T extends { deleted_at: string | null }>(row: T) =>
  row.deleted_at === null;

function bySiblingOrder(a: Notebook, b: Notebook): number {
  return (
    a.position - b.position ||
    a.name.localeCompare(b.name) ||
    a.id.localeCompare(b.id)
  );
}

/** Oldest first, so the earlier note keeps the plain name on a collision. */
function byCreation(a: Note, b: Note): number {
  return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
}

function joinPath(parent: string, name: string): string {
  return parent ? `${parent}/${name}` : name;
}

interface FolderWalk {
  children: Map<string | null, Notebook[]>;
  taken: Map<string, Set<string>>;
}

/**
 * Folders under `parent` (recursively), each named uniquely among its
 * siblings. `seen` guards against a parent cycle.
 */
function childFolders(
  walk: FolderWalk,
  parent: Folder | null,
  seen: ReadonlySet<string>,
): Folder[] {
  const key = parent?.id ?? "";
  const taken = walk.taken.get(key) ?? new Set<string>();
  walk.taken.set(key, taken);
  return (walk.children.get(parent?.id ?? null) ?? [])
    .filter((notebook) => !seen.has(notebook.id))
    .toSorted(bySiblingOrder)
    .map((notebook) => ({
      id: notebook.id,
      path: joinPath(
        parent?.path ?? "",
        claimName(taken, safeFileName(notebook.name)),
      ),
      names: [...(parent?.names ?? []), notebook.name],
    }))
    .flatMap((folder) => [
      folder,
      ...childFolders(walk, folder, new Set([...seen, folder.id])),
    ]);
}

/**
 * Folder of every live notebook reachable from the top level; a notebook
 * whose parent is gone counts as top level.
 */
function allFolders(notebooks: readonly Notebook[]): {
  folders: Folder[];
  taken: Map<string, Set<string>>;
} {
  const ids = new Set(notebooks.map((notebook) => notebook.id));
  const parentOf = (notebook: Notebook) =>
    notebook.parent_id !== null && ids.has(notebook.parent_id)
      ? notebook.parent_id
      : null;
  const walk: FolderWalk = {
    children: Map.groupBy(notebooks, parentOf),
    taken: new Map(),
  };
  return { folders: childFolders(walk, null, new Set()), taken: walk.taken };
}

/** Folders of the subtree of `rootId`, re-rooted so its folder is at the top. */
function subtreeFolders(folders: readonly Folder[], rootId: string): Folder[] {
  const root = folders.find((folder) => folder.id === rootId);
  if (!root) return [];
  const prefix = root.path.slice(0, root.path.lastIndexOf("/") + 1);
  return folders
    .filter(
      (folder) =>
        folder.path === root.path || folder.path.startsWith(`${root.path}/`),
    )
    .map((folder) => ({ ...folder, path: folder.path.slice(prefix.length) }));
}

function tagNamesByNote(library: ExportLibrary): Map<string, string[]> {
  const names = new Map(
    library.tags.filter(isLive).map((tag) => [tag.id, tag.name]),
  );
  const links = library.noteTags.filter(
    (link) => isLive(link) && names.has(link.tag_id),
  );
  return new Map(
    [...Map.groupBy(links, (link) => link.note_id)].map(
      ([noteId, noteLinks]) => [
        noteId,
        [
          ...new Set(noteLinks.map((link) => names.get(link.tag_id) ?? "")),
        ].toSorted((a, b) => a.localeCompare(b)),
      ],
    ),
  );
}

interface FileContext {
  extension: string;
  tags: Map<string, string[]>;
  taken: Map<string, Set<string>>;
}

/** Files of the notes of one folder (`folder` null: the archive's top level). */
function folderFiles(
  context: FileContext,
  folder: Folder | null,
  notes: readonly Note[],
): ExportFile[] {
  const key = folder?.id ?? "";
  const taken = context.taken.get(key) ?? new Set<string>();
  context.taken.set(key, taken);
  return notes.toSorted(byCreation).map((note) => ({
    path: joinPath(
      folder?.path ?? "",
      claimName(taken, safeFileName(note.title), context.extension),
    ),
    note,
    notebook: folder?.names ?? [],
    tags: context.tags.get(note.id) ?? [],
  }));
}

/**
 * Notes of a full export whose notebook is gone (deleted, or unreachable
 * from the top level): they go at the top level of the archive, so the
 * safety net loses nothing. `placed` holds the ids of every notebook that
 * has a folder.
 */
export function orphanNotes(
  notesByNotebook: ReadonlyMap<string, readonly Note[]>,
  placed: ReadonlySet<string>,
): Note[] {
  return [...notesByNotebook]
    .filter(([id]) => !placed.has(id))
    .flatMap(([, notes]) => notes);
}

/**
 * Folders and files of an archive. Reads every list once (grouped by key),
 * so thousands of notes are laid out in one pass. Orphan notes only belong
 * to a full export, never to a notebook's.
 */
export function exportLayout(
  library: ExportLibrary,
  options: ExportLayoutOptions,
): ExportLayout {
  const all = allFolders(library.notebooks.filter(isLive));
  const rootId = options.rootNotebookId ?? null;
  const folders =
    rootId === null ? all.folders : subtreeFolders(all.folders, rootId);
  const notesByNotebook = Map.groupBy(
    library.notes.filter((note) => isLive(note) && note.trashed_at === null),
    (note) => note.notebook_id,
  );
  const context: FileContext = {
    extension: options.extension,
    tags: tagNamesByNote(library),
    taken: all.taken,
  };
  const placed = new Set(all.folders.map((folder) => folder.id));
  const orphans = rootId === null ? orphanNotes(notesByNotebook, placed) : [];
  return {
    folders: folders.map((folder) => folder.path),
    files: [
      ...folderFiles(context, null, orphans),
      ...folders.flatMap((folder) =>
        folderFiles(context, folder, notesByNotebook.get(folder.id) ?? []),
      ),
    ],
  };
}
