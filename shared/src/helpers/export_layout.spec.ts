import { expect, test } from "vitest";
import type { Note, NoteTag, Notebook, Tag } from "../entities.js";
import {
  exportLayout,
  orphanNotes,
  type ExportLibrary,
} from "./export_layout.js";

const base = {
  user_id: "u1",
  revision: 1,
  sync_seq: 1,
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-01T10:00:00.000Z",
  deleted_at: null,
};

function notebook(
  id: string,
  name: string,
  parent_id: string | null = null,
  position = 1,
): Notebook {
  return {
    ...base,
    id,
    name,
    parent_id,
    position,
    icon: null,
    is_default: false,
  };
}

function note(
  id: string,
  title: string,
  notebook_id: string,
  overrides: Partial<Note> = {},
): Note {
  return {
    ...base,
    id,
    title,
    body: `body of ${id}`,
    status: "none",
    pinned: false,
    notebook_id,
    trashed_at: null,
    agent_unread: false,
    ...overrides,
  };
}

function tag(id: string, name: string): Tag {
  return { ...base, id, name, color: "mint" };
}

function link(id: string, note_id: string, tag_id: string): NoteTag {
  return { ...base, id, note_id, tag_id };
}

function library(overrides: Partial<ExportLibrary> = {}): ExportLibrary {
  return {
    notebooks: [
      notebook("work", "Work"),
      notebook("projects", "Projects", "work"),
      notebook("home", "Home", null, 2),
    ],
    notes: [
      note("n1", "Roadmap", "projects"),
      note("n2", "Groceries", "home"),
      note("n3", "Plan", "work"),
    ],
    tags: [],
    noteTags: [],
    ...overrides,
  };
}

const paths = (lib: ExportLibrary, rootNotebookId?: string) =>
  exportLayout(lib, { extension: ".md", rootNotebookId }).files.map(
    (file) => file.path,
  );

test("mirrors the notebook tree with nested folders", () => {
  const layout = exportLayout(library(), { extension: ".md" });
  expect(layout.folders).toEqual(["Work", "Work/Projects", "Home"]);
  expect(layout.files.map((file) => file.path).toSorted()).toEqual([
    "Home/Groceries.md",
    "Work/Plan.md",
    "Work/Projects/Roadmap.md",
  ]);
});

test("gives each file its notebook path label", () => {
  const file = exportLayout(library(), { extension: ".md" }).files.find(
    (entry) => entry.note.id === "n1",
  );
  expect(file?.notebook).toEqual(["Work", "Projects"]);
});

test("keeps empty notebooks as folders", () => {
  const layout = exportLayout(library({ notes: [] }), { extension: ".md" });
  expect(layout.folders).toContain("Home");
  expect(layout.files).toEqual([]);
});

test("leaves out trashed and deleted notes and deleted notebooks", () => {
  const lib = library({
    notebooks: [
      notebook("work", "Work"),
      { ...notebook("old", "Old"), deleted_at: "2026-12-02T00:00:00.000Z" },
    ],
    notes: [
      note("n1", "Kept", "work"),
      note("n2", "Trashed", "work", { trashed_at: "2026-12-02T00:00:00.000Z" }),
      note("n3", "Deleted", "work", { deleted_at: "2026-12-02T00:00:00.000Z" }),
    ],
  });
  const layout = exportLayout(lib, { extension: ".md" });
  expect(layout.folders).toEqual(["Work"]);
  expect(layout.files.map((file) => file.path)).toEqual(["Work/Kept.md"]);
});

test("keeps notes whose notebook is gone at the top level of a full export", () => {
  const lib = library({
    notebooks: [notebook("work", "Work")],
    notes: [note("n1", "Lost", "missing")],
  });
  const layout = exportLayout(lib, { extension: ".md" });
  expect(layout.files.map((file) => [file.path, file.notebook])).toEqual([
    ["Lost.md", []],
  ]);
});

test("numbers notes with the same title in a folder, oldest first, ignoring case", () => {
  const lib = library({
    notebooks: [notebook("work", "Work")],
    notes: [
      note("b", "plan", "work", { created_at: "2026-12-02T00:00:00.000Z" }),
      note("a", "Plan", "work", { created_at: "2026-12-01T00:00:00.000Z" }),
      note("c", "", "work"),
    ],
  });
  expect(paths(lib).toSorted()).toEqual([
    "Work/Plan.md",
    "Work/plan (2).md",
    "Work/untitled.md",
  ]);
});

test("numbers sibling notebooks with the same name", () => {
  const lib = library({
    notebooks: [notebook("a", "Work"), notebook("b", "work", null, 2)],
    notes: [note("n1", "One", "a"), note("n2", "Two", "b")],
  });
  expect(paths(lib)).toEqual(["Work/One.md", "work (2)/Two.md"]);
});

test("sanitizes notebook names into folder names", () => {
  const lib = library({
    notebooks: [notebook("a", "Q1/Q2: plans")],
    notes: [note("n1", "a?b", "a")],
  });
  expect(paths(lib)).toEqual(["Q1-Q2- plans/a-b.md"]);
});

test("does not loop on a parent cycle", () => {
  const lib = library({
    notebooks: [notebook("a", "A", "b"), notebook("b", "B", "a")],
    notes: [note("n1", "Cycled", "a")],
  });
  expect(paths(lib)).toEqual(["Cycled.md"]);
});

test("exports one notebook with its sub-notebooks, its folder at the top", () => {
  const layout = exportLayout(library(), {
    extension: ".html",
    rootNotebookId: "work",
  });
  expect(layout.folders).toEqual(["Work", "Work/Projects"]);
  expect(layout.files.map((file) => file.path).toSorted()).toEqual([
    "Work/Plan.html",
    "Work/Projects/Roadmap.html",
  ]);
});

test("re-roots a nested notebook export and keeps the full notebook label", () => {
  const layout = exportLayout(library(), {
    extension: ".md",
    rootNotebookId: "projects",
  });
  expect(layout.folders).toEqual(["Projects"]);
  expect(layout.files.map((file) => [file.path, file.notebook])).toEqual([
    ["Projects/Roadmap.md", ["Work", "Projects"]],
  ]);
});

test("exports nothing for an unknown notebook", () => {
  expect(
    exportLayout(library(), { extension: ".md", rootNotebookId: "nope" }),
  ).toEqual({ folders: [], files: [] });
});

test("lists live tag names of each note, sorted and without duplicates", () => {
  const lib = library({
    tags: [
      tag("t1", "work"),
      tag("t2", "idea"),
      { ...tag("t3", "gone"), deleted_at: "2026-12-02T00:00:00.000Z" },
    ],
    noteTags: [
      link("l1", "n1", "t1"),
      link("l2", "n1", "t2"),
      link("l3", "n1", "t3"),
      { ...link("l4", "n1", "t1"), id: "l4" },
      { ...link("l5", "n2", "t1"), deleted_at: "2026-12-02T00:00:00.000Z" },
    ],
  });
  const files = exportLayout(lib, { extension: ".md" }).files;
  expect(files.find((file) => file.note.id === "n1")?.tags).toEqual([
    "idea",
    "work",
  ]);
  expect(files.find((file) => file.note.id === "n2")?.tags).toEqual([]);
});

test("tells a notebook named with a slash from a sub-notebook", () => {
  const lib = library({
    notebooks: [
      notebook("ab", "A / B"),
      notebook("a", "A", null, 2),
      notebook("b", "B", "a"),
    ],
    notes: [note("n1", "Named", "ab"), note("n2", "Nested", "b")],
  });
  const labels = exportLayout(lib, { extension: ".md" }).files.map((file) => [
    file.note.id,
    file.notebook,
  ]);
  expect(labels).toEqual([
    ["n1", ["A / B"]],
    ["n2", ["A", "B"]],
  ]);
});

test("finds the notes whose notebook has no folder", () => {
  const lost = note("n1", "Lost", "missing");
  const kept = note("n2", "Kept", "work");
  const byNotebook = new Map([
    ["missing", [lost]],
    ["work", [kept]],
  ]);
  expect(orphanNotes(byNotebook, new Set(["work"]))).toEqual([lost]);
});

test("finds no orphan when every notebook has a folder", () => {
  const byNotebook = new Map([["work", [note("n2", "Kept", "work")]]]);
  expect(orphanNotes(byNotebook, new Set(["work"]))).toEqual([]);
  expect(orphanNotes(new Map(), new Set())).toEqual([]);
});
