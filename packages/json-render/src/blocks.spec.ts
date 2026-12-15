import type { InferComponentProps } from "@json-render/core";
import { describe, expect, expectTypeOf, it } from "vitest";

import { elmethisBlockCatalog as catalog, schema, type Spec } from "./index";

describe("elmethisBlockCatalog", () => {
  it("uses the shared schema for generation and validation without a UI library", () => {
    expect(catalog.schema).toBe(schema);
    expect(catalog.prompt()).toContain("NotionCallout");
    expect(JSON.stringify(catalog.jsonSchema())).toContain("TableCell");
    expectTypeOf<
      InferComponentProps<typeof catalog, "Heading">["level"]
    >().toEqualTypeOf<1 | 2 | 3 | 4 | 5 | 6>();
    const spec: Spec = {
      root: "task",
      state: { done: false },
      elements: {
        task: {
          type: "ToDo",
          props: { label: "Publish", checked: { $bindState: "/done" } },
          on: {
            change: {
              action: "setState",
              params: { statePath: "/edited", value: true },
            },
          },
        },
      },
    };
    expect(catalog.validate(spec).success).toBe(true);
  });

  it.each([
    ["Heading", { level: 7 }],
    ["List", { style: "checklist" }],
    ["RichText", { text: "draft", decoration: ["hidden"] }],
    ["NotionCallout", { icon: { kind: "image", emoji: "x" } }],
    ["Column", { widthRatio: -1 }],
    ["LinkText", { text: "Open", href: "java\nscript:alert(1)" }],
    ["File", { src: "data:text/html,untrusted" }],
    ["Html", { html: "hello", src: "/index.html" }],
    ["Html", { html: "hello", allowScripts: true }],
    ["Html", {}],
    ["Unknown", {}],
  ])("rejects invalid %s props", (type, props) => {
    expect(
      catalog.validate({ root: "a", elements: { a: { type, props } } }).success,
    ).toBe(false);
  });
});
