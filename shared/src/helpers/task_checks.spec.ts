import { expect, test } from "vitest";
import {
  countNewlyCheckedTasks,
  closesFence,
  fencedLines,
  isFenceLine,
  openingFence,
  markdownTasks,
} from "./task_checks.js";

test("lists the tasks of a body with their line and state", () => {
  const body =
    "# Plan\n\n- [ ] write\n- [x] read\n1. [X] numbered\n> - [ ] quoted";

  expect(markdownTasks(body)).toEqual([
    { line: 3, text: "write", done: false },
    { line: 4, text: "read", done: true },
    { line: 5, text: "numbered", done: true },
    { line: 6, text: "quoted", done: false },
  ]);
});

test("ignores tasks inside fenced code blocks", () => {
  const body = "```md\n- [x] example\n```\n- [x] real";

  expect(markdownTasks(body)).toEqual([{ line: 4, text: "real", done: true }]);
});

test("returns no task for an empty body or plain lists", () => {
  expect(markdownTasks("")).toEqual([]);
  expect(markdownTasks("- item\n- [link](x)")).toEqual([]);
});

test("recognizes fence lines and the lines they enclose", () => {
  expect(isFenceLine("```ts")).toBe(true);
  expect(isFenceLine("   ~~~")).toBe(true);
  expect(isFenceLine("    ```")).toBe(false);
  expect(fencedLines(["a", "```", "b", "```", "c"])).toEqual([
    false,
    true,
    true,
    true,
    false,
  ]);
});

test("reads the character and length of an opening fence", () => {
  expect(openingFence("```ts")).toEqual({ char: "`", length: 3 });
  expect(openingFence("  ~~~~ js `x`")).toEqual({ char: "~", length: 4 });
  expect(openingFence("text")).toBeNull();
  expect(openingFence("    ```")).toBeNull();
  // Backticks in the info string: inline code, not a fence.
  expect(openingFence("```a` b")).toBeNull();
});

test("closes a fence only with the same character, at least as long, without info string", () => {
  const open = { char: "`", length: 4 };

  expect(closesFence("````", open)).toBe(true);
  expect(closesFence("   `````  ", open)).toBe(true);
  expect(closesFence("```", open)).toBe(false);
  expect(closesFence("~~~~", open)).toBe(false);
  expect(closesFence("````ts", open)).toBe(false);
  expect(closesFence("    ````", open)).toBe(false);
});

test("a tilde line inside a backtick block does not close it, nor the reverse", () => {
  expect(fencedLines(["```", "~~~", "- [x] a", "```", "- [x] b"])).toEqual([
    true,
    true,
    true,
    true,
    false,
  ]);
  expect(fencedLines(["~~~", "```", "x", "~~~", "y"])).toEqual([
    true,
    true,
    true,
    true,
    false,
  ]);
});

test("a shorter fence or one with an info string does not close the block", () => {
  expect(fencedLines(["````", "```", "x", "```js", "````", "y"])).toEqual([
    true,
    true,
    true,
    true,
    true,
    false,
  ]);
});

test("an unclosed fence runs to the end of the body", () => {
  expect(fencedLines(["a", "~~~", "b"])).toEqual([false, true, true]);
});

test("counts the tasks after a block that holds the other fence character", () => {
  const body = "```\n~~~\n- [x] in code\n```\n- [x] real";

  expect(markdownTasks(body)).toEqual([{ line: 5, text: "real", done: true }]);
  expect(countNewlyCheckedTasks("", body)).toBe(1);
});

test("counts a task checked between two versions", () => {
  expect(countNewlyCheckedTasks("- [ ] a\n- [ ] b", "- [x] a\n- [ ] b")).toBe(
    1,
  );
});

test("counts several tasks checked at once", () => {
  expect(countNewlyCheckedTasks("- [ ] a\n- [ ] b", "- [x] a\n- [X] b")).toBe(
    2,
  );
});

test("counts a task added already checked", () => {
  expect(countNewlyCheckedTasks("", "- [x] done on paper")).toBe(1);
});

test("counts nothing when checked tasks are only moved or edited around", () => {
  const before = "- [x] a\n- [ ] b\n- [x] c";
  const after = "intro\n\n- [x] c\n- [ ] b\n- [x] a";

  expect(countNewlyCheckedTasks(before, after)).toBe(0);
});

test("never counts negatively when tasks are unchecked or removed", () => {
  expect(countNewlyCheckedTasks("- [x] a\n- [x] b", "- [ ] a")).toBe(0);
});

test("counts duplicates of the same text separately", () => {
  expect(
    countNewlyCheckedTasks("- [x] call\n- [ ] call", "- [x] call\n- [x] call"),
  ).toBe(1);
});

test("counts a check and ignores an uncheck in the same change", () => {
  expect(countNewlyCheckedTasks("- [x] a\n- [ ] b", "- [ ] a\n- [x] b")).toBe(
    1,
  );
});
