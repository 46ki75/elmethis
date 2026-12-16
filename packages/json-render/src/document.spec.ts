import { expect, expectTypeOf, it } from "vitest";

import {
  ELMETHIS_BLOCK_CATALOG_ID,
  ELMETHIS_BLOCK_CATALOG_VERSION,
  createBlockDocument,
  parseBlockDocument,
  type ElmethisBlockDocument,
  type Spec,
} from "./index";

const spec: Spec = {
  root: "page",
  elements: {
    page: {
      type: "Toggle",
      props: {},
      slots: { summary: ["title"] },
      children: ["task"],
    },
    title: { type: "Heading", props: { level: 2, text: "Packing list" } },
    task: {
      type: "ToDo",
      props: { label: "Map", checked: { $bindState: "/packed" } },
      on: {
        change: {
          action: "setState",
          params: { statePath: "/dirty", value: true },
        },
      },
    },
  },
  state: { packed: false, version: 17 },
};

const persisted = { catalog: "elmethis-block", version: "0.1", spec };

it("writes the current block version outside the JSON Render spec", () => {
  const original = structuredClone(spec);
  const document = createBlockDocument(spec);
  expectTypeOf(document).toEqualTypeOf<ElmethisBlockDocument>();
  expectTypeOf(document.spec).toEqualTypeOf<Spec>();
  expect(document.catalog).toBe(ELMETHIS_BLOCK_CATALOG_ID);
  expect(document.version).toBe(ELMETHIS_BLOCK_CATALOG_VERSION);
  expect(document.spec).toEqual(original);
  expect(spec).toEqual(original);
});

it("normalizes legacy flat specs and persisted documents to the same current envelope", () => {
  const current = createBlockDocument(spec);
  for (const value of [spec, persisted, current]) {
    const input: unknown = JSON.parse(JSON.stringify(value));
    const document = parseBlockDocument(input);
    expect(document).toEqual(current);
    expect(createBlockDocument(document.spec)).toEqual(document);
    expect(input).toEqual(value);
  }
});

it.each([
  "0.0",
  "0.1.0",
  "v0.1",
  "0.2.0",
  "99.0",
  "latest",
  "",
  null,
  0.1,
  undefined,
])("rejects unsupported or missing catalog version %j", (version) => {
  expect(() => parseBlockDocument({ ...persisted, version })).toThrow(
    /version/i,
  );
});

it("does not interpret a different catalog as Elmethis blocks", () => {
  expect(() => parseBlockDocument({ ...persisted, catalog: "other" })).toThrow(
    /catalog/i,
  );
});

it.each([
  null,
  {},
  { spec },
  { ...persisted, spec: null },
  { ...persisted, spec: persisted },
  { ...persisted, unexpected: true },
  { ...spec, ...persisted, version: "99.0" },
  { ...spec, version: "99.0" },
  { ...spec, catalogVersion: "99.0" },
  { ...persisted, spec: { ...spec, version: "99.0" } },
])("rejects malformed or ambiguous documents (%#)", (input) => {
  expect(() => parseBlockDocument(input)).toThrow();
});

it("omits a null event placeholder when normalizing stored JSON", () => {
  const input = {
    root: "p",
    elements: { p: { type: "Paragraph", props: {}, on: null } },
  };
  const { spec: parsed } = parseBlockDocument(input);
  expect(parsed.elements.p).not.toHaveProperty("on");
  expect(input.elements.p.on).toBeNull();
});

it.each<Spec>([
  { root: "missing", elements: {} },
  { root: "constructor", elements: { p: { type: "Divider", props: {} } } },
  {
    root: "p",
    elements: {
      p: { type: "Toggle", props: {}, slots: { summary: ["toString"] } },
    },
  },
  { root: "p", elements: { p: { type: "Unknown", props: {} } } },
  { root: "p", elements: { p: { type: "Heading", props: { level: 9 } } } },
  {
    root: "p",
    elements: { p: { type: "Column", props: {}, children: ["missing"] } },
  },
])("rejects invalid specs on read and write (%#)", (input) => {
  expect(() => createBlockDocument(input)).toThrow();
  expect(() => parseBlockDocument(input)).toThrow();
  expect(() => parseBlockDocument({ ...persisted, spec: input })).toThrow();
});
