import { createStateStore } from "@json-render/core";
import { expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import {
  defineActionHandlers,
  defineCatalog,
  dispatchActions,
  rebaseState,
  resolveRepeatRows,
  schema,
  type Spec,
} from "./index";

const catalog = defineCatalog(schema, {
  components: {
    Panel: { props: z.object({}), slots: ["default", "footer"] },
    Button: { props: z.object({ label: z.string() }), events: ["press"] },
  },
  actions: { add: { params: z.object({ amount: z.number() }) } },
});

it("validates flat specs with slots, dynamic props and declared events in Node", () => {
  const spec: Spec = {
    root: "panel",
    state: { label: "More" },
    elements: {
      panel: { type: "Panel", props: {}, slots: { footer: ["button"] } },
      button: {
        type: "Button",
        props: { label: { $state: "/label" } },
        on: { press: { action: "add", params: { amount: 1 } } },
      },
    },
  };
  expect(catalog.validate(spec).success).toBe(true);
  expect(catalog.prompt()).toContain("Button");
  spec.elements.button.on = { press: { action: "undeclared" } };
  expect(catalog.validate(spec).success).toBe(false);
});

it("validates action parameters and resolves each step against the current store", async () => {
  const store = createStateStore({ count: 0 });
  const handlers = defineActionHandlers(catalog, {
    add: (params, state) => {
      expectTypeOf(params.amount).toEqualTypeOf<number>();
      state.set("/count", Number(state.get("/count")) + params.amount);
    },
  });
  await dispatchActions(
    [
      { action: "add", params: { amount: 2 } },
      {
        action: "setState",
        params: { statePath: "/total", value: { $state: "/count" } },
      },
    ],
    { handlers },
    store,
  );
  expect(store.get("/total")).toBe(2);
  await expect(
    dispatchActions(
      [{ action: "add", params: { amount: "invalid" } }],
      { handlers },
      store,
    ),
  ).rejects.toThrow();
  expect(store.get("/count")).toBe(2);
});

it("rebases streamed state on local edits without changing either snapshot", () => {
  const previous = { rows: [{ id: "a", name: "Ada" }], title: "Team" };
  const current = { rows: [{ id: "a", name: "Grace" }], title: "Team" };
  const incoming = {
    rows: [...previous.rows, { id: "b", name: "Katherine" }],
    title: "Members",
  };
  expect(rebaseState(previous, structuredClone(previous), current)).toBe(
    current,
  );
  expect(rebaseState(previous, incoming, current)).toEqual({
    rows: [current.rows[0], incoming.rows[1]],
    title: "Members",
  });
  expect(current.rows).toHaveLength(1);
  expect(incoming.rows[0].name).toBe("Ada");
});

it("resolves stable keys and item paths inside an enclosing repeat", () => {
  const row = { id: "a" };
  const stateModel = { groups: [{ people: [row] }] };
  const repeat = { statePath: { $item: "people" }, key: "id" };
  expect(resolveRepeatRows(repeat, { stateModel })).toEqual([]);
  expect(
    resolveRepeatRows(repeat, { stateModel, repeatBasePath: "/groups/0" }),
  ).toEqual([
    {
      key: "a",
      scope: {
        repeatItem: row,
        repeatIndex: 0,
        repeatBasePath: "/groups/0/people/0",
      },
    },
  ]);
});
