// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

// The color tokens are named after their role (issue #296). Tailwind says nothing about a class
// of a token that no longer exists: the element just loses its color.
const source = fileURLToPath(new URL("..", import.meta.url));
const files = readdirSync(source, { recursive: true, encoding: "utf8" })
  .filter(
    (path) =>
      /\.(?:vue|astro|css|ts)$/.test(path) && !path.endsWith(".spec.ts"),
  )
  .map((path) => ({ path, text: readFileSync(join(source, path), "utf8") }));

test("uses no color token under its former name", () => {
  const former =
    /(?<![\w-])(?:-?-color|bg|text|border(?:-[trblxy])?|ring|divide|fill|stroke|from|via|to|outline|decoration|accent|caret)-(?:cream|butter|cocoa|coral|white|outline)(?![\w]|-(?!soft|deep))/;

  const offenders = files.filter(({ text }) => former.test(text));

  expect(files.length).toBeGreaterThan(0);
  expect(offenders.map(({ path }) => path)).toEqual([]);
});
