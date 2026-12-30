import { describe, expect, test } from "vitest";
import { mergeAssistantSettings } from "./assistant_providers.js";

describe("mergeAssistantSettings", () => {
  const current = {
    provider: "mistral" as const,
    models: { mistral: "small", groq: "llama" },
    customBaseUrl: "https://a.example.test/v1",
  };

  test("replaces only the fields of the change", () => {
    expect(mergeAssistantSettings(current, { provider: "groq" })).toEqual({
      ...current,
      provider: "groq",
    });
    expect(mergeAssistantSettings(current, { customBaseUrl: "" })).toEqual({
      ...current,
      customBaseUrl: "",
    });
  });

  test("merges the models one by one", () => {
    expect(
      mergeAssistantSettings(current, { models: { groq: "" } }).models,
    ).toEqual({
      mistral: "small",
      groq: "",
    });
  });

  test.each([null, undefined])("starts from nothing (%s)", (none) => {
    expect(mergeAssistantSettings(none, { provider: "groq" })).toEqual({
      provider: "groq",
    });
  });
});
