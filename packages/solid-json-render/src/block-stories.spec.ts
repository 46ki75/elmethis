import {
  createBlockDocument,
  elmethisBlockCatalog,
  parseBlockDocument,
  type Spec,
} from "@elmethis/json-render";
import { validateSpec } from "@json-render/core";
import { expect, it } from "vitest";

const modules = import.meta.glob<Record<string, { args: { spec: Spec } }>>(
  "./block-stories/*.stories.tsx",
  { eager: true },
);
const stories = Object.values(modules).flatMap((module) =>
  Object.entries(module).filter(([name]) => name !== "default"),
);

it("has a dedicated story for every Elmethis block type", () => {
  expect(stories.map(([name]) => name).sort()).toEqual(
    [...elmethisBlockCatalog.componentNames].sort(),
  );
});

it.each(stories)(
  "%s uses its block in a valid, connected spec",
  (name, story) => {
    const { spec } = story.args;
    const saved = JSON.stringify(createBlockDocument(spec));
    expect(parseBlockDocument(JSON.parse(saved)).spec).toEqual(spec);
    expect(validateSpec(spec, { checkOrphans: true }).issues).toEqual([]);
    expect(Object.values(spec.elements).map((block) => block.type)).toContain(
      name,
    );
  },
);
