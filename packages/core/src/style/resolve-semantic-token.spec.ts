import { describe, expect, it, vi } from "vitest";

import { resolveSemanticToken } from "./resolve-semantic-token";
import type { SemanticValue } from "./token";

vi.mock("./token", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./token")>();
  const fixtures = {
    "test-short-hex": { common: "oklch(from #AbC l c h / 50%)" },
    "test-white-alpha": { common: "oklch(from WHITE l c h / 0.25)" },
    "test-alpha-out-of-range": { common: "oklch(from #abc l c h / 101%)" },
    "test-cycle-a": { light: "var(--elmethis-test-cycle-b)", dark: "#000000" },
    "test-cycle-b": { common: "var(--elmethis-test-cycle-a)" },
    "test-missing-reference": { common: "var(--elmethis-test-missing)" },
    "test-external-reference": { common: "var(--app-color)" },
  } satisfies Record<string, SemanticValue>;
  return {
    ...actual,
    semanticTokens: { ...actual.semanticTokens, ...fixtures },
  };
});

describe("resolveSemanticToken", () => {
  it.each([
    ["test-short-hex", "#aabbcc80"],
    ["test-white-alpha", "#ffffff40"],
  ])("resolves %s to %s", (token, expected) => {
    expect(resolveSemanticToken(token, "light")).toBe(expected);
  });

  it("rejects alpha percentages above 100", () => {
    expect(() =>
      resolveSemanticToken("test-alpha-out-of-range", "light"),
    ).toThrow("Alpha percentage is outside 0-100: 101");
  });

  it("rejects a circular reference only in the affected theme", () => {
    expect(resolveSemanticToken("test-cycle-a", "dark")).toBe("#000000");
    expect(() => resolveSemanticToken("test-cycle-a", "light")).toThrow(
      "Circular semantic token reference: test-cycle-a",
    );
  });

  it("reports the name of a missing Elmethis token", () => {
    expect(() =>
      resolveSemanticToken("test-missing-reference", "light"),
    ).toThrow("Unknown semantic token: test-missing");
  });

  it("leaves non-Elmethis custom properties untouched", () => {
    expect(resolveSemanticToken("test-external-reference", "light")).toBe(
      "var(--app-color)",
    );
  });
});
