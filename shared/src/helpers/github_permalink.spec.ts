import { expect, test } from "vitest";
import {
  extractGithubSnippet,
  githubRawUrl,
  githubSnippetFileName,
  githubSnippetKey,
  maxGithubSnippetLines,
  parseGithubPermalink,
} from "./github_permalink.js";

const sha = "0123456789abcdef0123456789abcdef01234567";

test("parses a permalink to a line range", () => {
  expect(
    parseGithubPermalink(
      `https://github.com/acme/widgets/blob/${sha}/src/lib/main.ts#L10-L20`,
    ),
  ).toEqual({
    owner: "acme",
    repo: "widgets",
    ref: sha,
    path: "src/lib/main.ts",
    startLine: 10,
    endLine: 20,
  });
});

test("parses a link to a single line", () => {
  const link = parseGithubPermalink(
    "https://github.com/acme/widgets/blob/main/README.md#L7",
  );

  expect(link?.startLine).toBe(7);
  expect(link?.endLine).toBe(7);
});

test("ignores column markers and orders a reversed range", () => {
  const link = parseGithubPermalink(
    "https://github.com/acme/widgets/blob/v1.2.0/a.py#L30C5-L12C1",
  );

  expect(link?.startLine).toBe(12);
  expect(link?.endLine).toBe(30);
});

test("ignores the query string and decodes the path", () => {
  const link = parseGithubPermalink(
    "https://github.com/acme/widgets/blob/main/docs/my%20file.md?plain=1#L1-L3",
  );

  expect(link?.path).toBe("docs/my file.md");
});

test.each([
  ["no line fragment", "https://github.com/acme/widgets/blob/main/a.ts"],
  ["line zero", "https://github.com/acme/widgets/blob/main/a.ts#L0"],
  ["another fragment", "https://github.com/acme/widgets/blob/main/a.ts#readme"],
  ["a tree link", "https://github.com/acme/widgets/tree/main/src#L1"],
  ["no file path", "https://github.com/acme/widgets/blob/main#L1"],
  ["another host", "https://gitlab.com/acme/widgets/blob/main/a.ts#L1"],
  ["a look-alike host", "https://github.com.evil.test/a/b/blob/main/a.ts#L1"],
  ["plain http", "http://github.com/acme/widgets/blob/main/a.ts#L1"],
  ["credentials in the URL", "https://user@github.com/a/b/blob/main/a.ts#L1"],
  ["a custom port", "https://github.com:8443/a/b/blob/main/a.ts#L1"],
  ["a parent directory segment", "https://github.com/a/b/blob/main/%2E%2E/a.ts#L1"],
  ["a broken escape", "https://github.com/a/b/blob/main/%E0%A4%A.ts#L1"],
  ["an odd owner name", "https://github.com/a%40b/c/blob/main/a.ts#L1"],
  ["not a URL", "github snippet"],
  ["an empty string", ""],
])("returns null for %s", (_label, url) => {
  expect(parseGithubPermalink(url)).toBeNull();
});

test("builds the raw URL with encoded segments", () => {
  const link = parseGithubPermalink(
    "https://github.com/acme/widgets/blob/main/docs/my%20file%23.md#L1",
  );

  expect(githubRawUrl(link!)).toBe(
    "https://raw.githubusercontent.com/acme/widgets/main/docs/my%20file%23.md",
  );
});

test("gives each range of each file its own key", () => {
  const first = parseGithubPermalink(
    "https://github.com/acme/widgets/blob/main/a.ts#L1-L3",
  )!;
  const second = parseGithubPermalink(
    "https://github.com/acme/widgets/blob/main/a.ts#L1-L4",
  )!;

  expect(githubSnippetKey(first)).toBe("acme/widgets@main:a.ts#L1-L3");
  expect(githubSnippetKey(second)).not.toBe(githubSnippetKey(first));
});

test("extracts the lines of the range", () => {
  const content = "one\ntwo\nthree\nfour\n";

  expect(extractGithubSnippet(content, { startLine: 2, endLine: 3 })).toEqual({
    code: "two\nthree",
    startLine: 2,
    endLine: 3,
    truncated: false,
  });
});

test("handles Windows line endings", () => {
  const snippet = extractGithubSnippet("one\r\ntwo\r\nthree", {
    startLine: 1,
    endLine: 2,
  });

  expect(snippet?.code).toBe("one\ntwo");
});

test("stops at the end of a file shorter than the range", () => {
  const snippet = extractGithubSnippet("one\ntwo\n", { startLine: 2, endLine: 9 });

  expect(snippet).toEqual({
    code: "two",
    startLine: 2,
    endLine: 2,
    truncated: false,
  });
});

test("returns null when the range starts after the end of the file", () => {
  expect(extractGithubSnippet("one\n", { startLine: 2, endLine: 3 })).toBeNull();
  expect(extractGithubSnippet("", { startLine: 2, endLine: 2 })).toBeNull();
});

test("cuts a range longer than the limit", () => {
  const content = Array.from({ length: 500 }, (_, index) => `line ${index + 1}`).join("\n");

  const snippet = extractGithubSnippet(content, { startLine: 11, endLine: 400 });

  expect(snippet?.code.split("\n")).toHaveLength(maxGithubSnippetLines);
  expect(snippet?.endLine).toBe(10 + maxGithubSnippetLines);
  expect(snippet?.truncated).toBe(true);
});

test("names a snippet after its file", () => {
  expect(githubSnippetFileName({ path: "src/lib/main.ts" })).toBe("main.ts");
  expect(githubSnippetFileName({ path: "README.md" })).toBe("README.md");
});
