import { expect, test } from "vitest";
import { brand } from "../brand.js";
import type { Note } from "../entities.js";
import {
  archiveAttachmentPath,
  accountArchiveEntries,
  accountArchiveName,
  accountArchiveNotePath,
  exportFileMarkdown,
  fullArchiveName,
} from "./export_archive.js";
import type { ExportFile } from "./export_layout.js";

const day = new Date(2026, 11, 8, 15, 30);

const note: Note = {
  id: "plan",
  user_id: "u1",
  revision: 1,
  sync_seq: 1,
  created_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-02T10:00:00.000Z",
  deleted_at: null,
  title: 'Plan: "Q3"',
  body: "# Goals\r\n- ship\r\n",
  status: "active",
  pinned: true,
  notebook_id: "projects",
  trashed_at: null,
  agent_unread: false,
};

const file: ExportFile = {
  path: "Work/Projects/Plan- -Q3-.md",
  note,
  notebook: ["Work", "Projects"],
  tags: ["idea"],
};

test("writes a note as front matter followed by its body as stored", () => {
  expect(exportFileMarkdown(file)).toBe(
    [
      "---",
      'id: "plan"',
      'title: "Plan: \\"Q3\\""',
      "notebook:",
      '  - "Work"',
      '  - "Projects"',
      "tags:",
      '  - "idea"',
      "status: active",
      "pinned: true",
      'created_at: "2026-12-01T10:00:00.000Z"',
      'updated_at: "2026-12-02T10:00:00.000Z"',
      "---",
      "",
      "# Goals\r\n- ship\r\n",
    ].join("\n"),
  );
});

test("writes empty lists for a note without notebook nor tags", () => {
  const text = exportFileMarkdown({ ...file, notebook: [], tags: [] });

  expect(text).toContain("notebook: []\ntags: []\n");
});

test("names the offline archive after the brand slug and the local day", () => {
  expect(fullArchiveName(day)).toBe(`${brand.slug}-export-2026-12-08.zip`);
});

test("names the account archive after the brand slug and the local day", () => {
  expect(accountArchiveName(day)).toBe(`${brand.slug}-account-2026-12-08.zip`);
});

test("puts the Markdown tree under its own folder", () => {
  expect(accountArchiveNotePath("Work/Plan.md")).toBe("notes/Work/Plan.md");
  expect(accountArchiveEntries).toEqual({
    notes: "notes",
    attachments: "attachments",
    manifest: "account.json",
  });
});

test("files an attachment under its id with a safe name", () => {
  expect(
    archiveAttachmentPath({ id: "a1", filename: "schéma: 1.png" }),
  ).toBe("attachments/a1/schéma- 1.png");
});

test("names an attachment without a usable file name", () => {
  expect(archiveAttachmentPath({ id: "a1", filename: "  " })).toBe(
    "attachments/a1/untitled",
  );
});

test("keeps the extension of an attachment whose name is cut", () => {
  const path = archiveAttachmentPath({
    id: "a1",
    filename: `${"é".repeat(200)}.webp`,
  });

  expect(path).toMatch(/^attachments\/a1\/é+\.webp$/);
  expect(new TextEncoder().encode(path.split("/")[2]).length).toBeLessThanOrEqual(120);
});
