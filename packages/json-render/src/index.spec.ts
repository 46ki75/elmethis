import { createStateStore } from "@json-render/core";
import { expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import {
  carryStreamPositions,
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

it("expands pushState ID placeholders without rewriting user input", async () => {
  const store = createStateStore({ draft: "$id", rows: [] });
  await dispatchActions(
    [
      {
        action: "pushState",
        params: {
          statePath: "/rows",
          value: { id: "$id", label: { $state: "/draft" } },
        },
      },
    ],
    {},
    store,
  );
  expect(store.get("/rows/0/id")).toMatch(/^[0-9a-f-]{36}$/);
  expect(store.get("/rows/0/label")).toBe("$id");
});

it("does not expand a repeated field selector as an ID placeholder", async () => {
  const store = createStateStore({ rows: [{ $id: "original" }], copies: [] });
  const [row] = resolveRepeatRows(
    { statePath: "/rows" },
    { stateModel: store.getSnapshot() },
  );
  await dispatchActions(
    [
      {
        action: "pushState",
        params: {
          statePath: "/copies",
          value: { id: "$id", source: { $item: "$id" } },
        },
      },
    ],
    {},
    store,
    row.scope,
  );
  expect(store.get("/copies/0/source")).toBe("original");
  expect(store.get("/copies/0/id")).not.toBe("$id");
});

it("resolves repeated action expressions against each step's live item", async () => {
  const store = createStateStore({ rows: [{ name: "Old" }] });
  const [row] = resolveRepeatRows(
    { statePath: "/rows" },
    { stateModel: store.getSnapshot() },
  );
  const reports: unknown[] = [];
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: { $item: "name" }, value: "New" },
      },
      {
        action: "report",
        params: {
          path: { $item: "name" },
          label: { $template: "Hello, ${name}" },
          data: { name: { $item: "name" } },
        },
      },
    ],
    { onAction: (_, params) => reports.push(params) },
    store,
    row.scope,
  );
  expect(reports).toEqual([
    { path: "/rows/0/name", label: "Hello, New", data: { name: "New" } },
  ]);
});

it("runs global actions after a keyed row removal but skips stale row writes", async () => {
  const store = createStateStore({ rows: [{ id: "a" }, { id: "b" }] });
  const [row] = resolveRepeatRows(
    { statePath: "/rows", key: "id" },
    { stateModel: store.getSnapshot() },
  );
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/rows", index: { $index: true } },
      },
      {
        action: "setState",
        params: { statePath: { $item: "done" }, value: true },
      },
      {
        action: "setState",
        params: { statePath: "/stale", value: { id: { $item: "id" } } },
      },
      { action: "setState", params: { statePath: "/dirty", value: true } },
    ],
    {},
    store,
    row.scope,
  );
  expect(store.getSnapshot()).toEqual({ rows: [{ id: "b" }], dirty: true });
});

it("re-locates nested keyed rows after confirmation and skips removed targets", async () => {
  const a = { id: "a", done: false };
  const b = { id: "b", done: false };
  const group = { name: "A", tasks: [a, b] };
  const other = { name: "B", tasks: [b] };
  const store = createStateStore({ groups: [group, other] });
  const stateModel = store.getSnapshot();
  const [outer] = resolveRepeatRows(
    { statePath: "/groups", key: "name" },
    { stateModel },
  );
  const [task] = resolveRepeatRows(
    { statePath: { $item: "tasks" }, key: "id" },
    { stateModel, ...outer.scope },
  );
  const confirm = async () => true;
  const complete = () =>
    dispatchActions(
      [
        {
          action: "setState",
          confirm: { title: "Complete", message: "Done?" },
          params: { statePath: { $item: "done" }, value: true },
        },
      ],
      { confirm },
      store,
      task.scope,
    );
  const pending = complete();
  store.set("/groups", [other, { ...group, tasks: [b, a] }]);
  await pending;
  expect(store.get("/groups/1/tasks/1/done")).toBe(true);
  expect(store.get("/groups/0/tasks/0/done")).toBe(false);
  const removed = complete();
  store.set("/groups", [other]);
  await removed;
  expect(store.get("/groups")).toEqual([other]);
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

it.each([null, false, "cleared"])(
  "does not recreate a locally cleared parent (%s) for a streamed removal",
  (profile) => {
    const previous = { profile: { name: "Ada", role: "Reader" } };
    expect(
      rebaseState(previous, { profile: { name: "Ada" } }, { profile }),
    ).toEqual({ profile });
  },
);

it("preserves unrelated edits when a stream updates existing rows", () => {
  const previous = {
    rows: [
      { id: "a", title: "Draft", done: false },
      { id: "b", title: "Review", done: false },
    ],
  };
  const current = structuredClone(previous);
  current.rows[0].done = true;
  const incoming = structuredClone(previous);
  incoming.rows[1].title = "Reviewed";
  expect(rebaseState(previous, incoming, current)).toEqual({
    rows: [current.rows[0], incoming.rows[1]],
  });
  incoming.rows[0].title = "Published";
  expect(rebaseState(previous, incoming, current)).toEqual({
    rows: [{ id: "a", title: "Published", done: true }, incoming.rows[1]],
  });
  expect(current.rows[0].title).toBe("Draft");
  expect(incoming.rows[0].done).toBe(false);
});

it("retains local additions while streaming edits to earlier rows", () => {
  const previous = { rows: [{ title: "Draft" }] };
  const incoming = { rows: [{ title: "Published" }] };
  const local = { title: "New" };
  const current = { rows: [...previous.rows, local] };
  expect(rebaseState(previous, incoming, current)).toEqual({
    rows: [...incoming.rows, local],
  });
});

it("keeps streamed indices stable across concurrent unkeyed appends", () => {
  const previous = { rows: ["A"] };
  const appended = { rows: ["A", "B"] };
  const current = rebaseState(previous, appended, { rows: ["A", "Local"] });
  expect(rebaseState(appended, { rows: ["A", "Updated"] }, current)).toEqual({
    rows: ["A", "Updated", "Local"],
  });
});

it("keeps local key order on streamed field changes but follows streamed moves", () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/rows", key: "id" },
      },
    },
  };
  const a = { id: "a", label: "A" };
  const b = { id: "b", label: "B" };
  const updated = { ...a, label: "A2" };
  const previous = { rows: [a, b] };
  const incoming = { rows: [updated, b] };
  const local = { rows: [b, a] };
  const added = { id: "c", label: "C" };
  expect(rebaseState(previous, incoming, local, spec)).toEqual({
    rows: [b, updated],
  });
  expect(
    rebaseState(previous, { rows: [updated, b, added] }, local, spec),
  ).toEqual({
    rows: [b, updated, added],
  });
  expect(rebaseState(previous, { rows: [added, a, b] }, local, spec)).toEqual({
    rows: [added, b, a],
  });
});

it("keeps local removals when other positions in an unkeyed array change", () => {
  expect(
    rebaseState({ names: ["A", "B"] }, { names: ["C", "B"] }, { names: ["A"] }),
  ).toEqual({ names: ["C"] });
});

it("does not mistake a local edit for the value of a removed row", () => {
  expect(
    rebaseState({ rows: ["A", "B"] }, { rows: ["A", "C"] }, { rows: ["B"] }),
  ).toEqual({ rows: ["B"] });
});

it("keeps the stream baseline when a locally edited row is removed after an append", async () => {
  const store = createStateStore({ rows: ["A", "B"] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [{ action: "setState", params: { statePath: "/rows/0", value: "X" } }],
    {},
    store,
  );
  const appended = { rows: ["A", "B", "C"] };
  const next = createStateStore(
    rebaseState(previous, appended, store.getSnapshot()),
  );
  expect(next.get("/rows")).toEqual(["X", "B", "C"]);
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/rows", index: 0 } }],
    {},
    next,
  );
  expect(
    rebaseState(appended, { rows: ["A", "D", "C"] }, next.getSnapshot()),
  ).toEqual({ rows: ["D", "C"] });
});

it("treats reordered record properties as a no-op stream patch", () => {
  const current = { rows: [{ id: "a", label: "Local" }] };
  const before = { rows: [{ id: "a", label: "Original" }] };
  const incoming = { rows: [{ label: "Original", id: "a" }] };
  expect(rebaseState(before, incoming, current)).toBe(current);
});

it("matches stream seeds regardless of object property insertion order", async () => {
  const previous = {
    rows: [
      { a: 1, b: 2 },
      { a: 3, b: 4 },
    ],
  };
  const store = createStateStore({
    rows: [
      { b: 2, a: 1 },
      { b: 4, a: 3 },
    ],
  });
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/rows", index: 0 } }],
    {},
    store,
  );
  const incoming = {
    rows: [
      { a: 9, b: 2 },
      { a: 3, b: 4 },
    ],
  };
  expect(rebaseState(previous, incoming, store.getSnapshot())).toEqual({
    rows: [{ a: 3, b: 4 }],
  });
});

it("retains compacted stream positions through immutable list actions", async () => {
  const store = createStateStore({ rows: ["A", "B"] });
  const previous = store.getSnapshot();
  const appended = { rows: ["A", "B", "C"] };
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/rows", index: 1 } }],
    {},
    store,
  );
  const local = rebaseState(previous, appended, store.getSnapshot());
  const edited = createStateStore(local);
  await dispatchActions(
    [{ action: "pushState", params: { statePath: "/rows", value: "Local" } }],
    {},
    edited,
  );
  expect(
    rebaseState(
      appended,
      { rows: ["A", "B", "Updated"] },
      edited.getSnapshot(),
    ),
  ).toEqual({ rows: ["A", "Updated", "Local"] });
});

it("preserves local additions through immutable edits to sibling rows", async () => {
  const store = createStateStore({ rows: ["A", "B"] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      { action: "removeState", params: { statePath: "/rows", index: 1 } },
      { action: "pushState", params: { statePath: "/rows", value: "Local" } },
      { action: "setState", params: { statePath: "/rows/0", value: "Edited" } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "Updated"] }, store.getSnapshot()),
  ).toEqual({ rows: ["Edited", "Local"] });
});

it.each(["Old", "New"])(
  "carries replaced list positions through a shallow store copy (stream title: %s)",
  async (title) => {
    const previous = { rows: ["A", "B"], title: "Old" };
    const store = createStateStore(previous);
    await dispatchActions(
      [
        { action: "removeState", params: { statePath: "/rows", index: 0 } },
        {
          action: "setState",
          params: { statePath: "/rows", value: ["Edited"] },
        },
      ],
      {},
      store,
    );
    const next = { ...structuredClone(previous), title };
    const result = rebaseState(previous, next, store.getSnapshot());
    expect(result === store.getSnapshot()).toBe(title === previous.title);
    const copy = createStateStore(result);
    expect(
      rebaseState(next, { ...next, rows: ["A", "C"] }, copy.getSnapshot()),
    ).toEqual({ rows: ["C"], title });
  },
);

it("keeps positions from a parent record write after a no-op rebase and shallow copy", async () => {
  const previous = { profile: { rows: ["A", "B"] } };
  const store = createStateStore(previous);
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/profile/rows", index: 0 },
      },
      {
        action: "setState",
        params: { statePath: "/profile", value: { rows: ["Edited"] } },
      },
    ],
    {},
    store,
  );
  const result = rebaseState(
    previous,
    structuredClone(previous),
    store.getSnapshot(),
  );
  expect(result).toBe(store.getSnapshot());
  const copy = createStateStore(result);
  expect(
    rebaseState(
      previous,
      { profile: { rows: ["A", "C"] } },
      copy.getSnapshot(),
    ),
  ).toEqual({ profile: { rows: ["C"] } });
});

it.each([false, true])(
  "carries nested replacement history through a shallow store copy (keyed: %s)",
  async (keyed) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const groups = (name: string, rows: string[]) => [{ id: "g", name, rows }];
    const previous = { title: "Old", groups: groups("G", ["A", "B"]) };
    const store = createStateStore(previous);
    await dispatchActions(
      [
        {
          action: "removeState",
          params: { statePath: "/groups/0/rows", index: 0 },
        },
        {
          action: "setState",
          params: { statePath: "/groups/0/rows", value: ["Edited"] },
        },
        {
          action: "setState",
          params: {
            statePath: "/groups",
            value: groups("Updated", ["Edited"]),
          },
        },
      ],
      {},
      store,
    );
    const middle = { ...previous, title: "New" };
    const copy = createStateStore(
      rebaseState(
        previous,
        middle,
        store.getSnapshot(),
        keyed ? spec : undefined,
      ),
    );
    const incoming = { ...middle, groups: groups("G", ["A", "C"]) };
    expect(
      rebaseState(
        middle,
        incoming,
        copy.getSnapshot(),
        keyed ? spec : undefined,
      ),
    ).toEqual({ title: "New", groups: groups("Updated", ["C"]) });
  },
);

it("preserves externally tracked list positions across a no-op rebase and shallow copy", async () => {
  const previous = { rows: ["A", "B"] };
  const store = createStateStore(previous);
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/rows", index: 0 } }],
    {},
    store,
  );
  const before = store.getSnapshot();
  store.set("/rows", ["Edited"]);
  carryStreamPositions(before, store.getSnapshot(), "/rows");
  let snapshot = store.getSnapshot();
  for (let i = 0; i < 3; i++) {
    const result = rebaseState(previous, structuredClone(previous), snapshot);
    expect(result).toBe(snapshot);
    snapshot = createStateStore(result).getSnapshot();
    expect(rebaseState(previous, { rows: ["A", "C"] }, snapshot)).toEqual({
      rows: ["C"],
    });
  }
});

it.each(["Old", "New"])(
  "keeps both destinations of a shared list independent across shallow store copies (title: %s)",
  async (title) => {
    const initial = { profile: { rows: ["A", "B"] }, title: "Old" };
    const saved = ["Edited"];
    const incoming = { ...initial, title };
    const copies = [];
    for (const index of [0, 1]) {
      const store = createStateStore(initial);
      await dispatchActions(
        [
          {
            action: "removeState",
            params: { statePath: "/profile/rows", index },
          },
        ],
        {},
        store,
      );
      const before = store.getSnapshot();
      store.set("/profile/rows", saved);
      carryStreamPositions(before, store.getSnapshot(), "/profile/rows");
      copies.push(
        createStateStore(rebaseState(initial, incoming, store.getSnapshot())),
      );
    }
    const updated = { ...incoming, profile: { rows: ["X", "Y"] } };
    expect(
      copies.map(
        (store) => rebaseState(incoming, updated, store.getSnapshot()).profile,
      ),
    ).toEqual([{ rows: ["Y"] }, { rows: ["X"] }]);
  },
);

it("transfers the selected history when shallow copies share identical root values", async () => {
  const previous = { rows: ["A", "B"] };
  const shared = ["Edited"];
  const snapshots = [];
  for (const index of [0, 1]) {
    const store = createStateStore(previous);
    await dispatchActions(
      [{ action: "removeState", params: { statePath: "/rows", index } }],
      {},
      store,
    );
    const before = store.getSnapshot();
    store.set("/rows", shared);
    carryStreamPositions(before, store.getSnapshot(), "/rows");
    snapshots.push(
      rebaseState(previous, structuredClone(previous), store.getSnapshot()),
    );
  }
  const updates = snapshots.map((snapshot) => {
    const copy = createStateStore(snapshot).getSnapshot();
    carryStreamPositions(snapshot, copy, "");
    return rebaseState(previous, { rows: ["X", "Y"] }, copy);
  });
  expect(updates).toEqual([{ rows: ["Y"] }, { rows: ["X"] }]);
});

it.each([false, true])(
  "keeps an untracked child baseline when replacing a parent and removing a row (keyed: %s)",
  async (keyed) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const groups = (rows: string[]) => [{ id: "g", rows }];
    const previous = { groups: groups(["A", "B"]) };
    const store = createStateStore(previous);
    await dispatchActions(
      [
        {
          action: "setState",
          params: { statePath: "/groups", value: groups(["X", "B"]) },
        },
        {
          action: "removeState",
          params: { statePath: "/groups/0/rows", index: 0 },
        },
      ],
      {},
      store,
    );
    expect(
      rebaseState(
        previous,
        { groups: groups(["A", "C"]) },
        store.getSnapshot(),
        keyed ? spec : undefined,
      ),
    ).toEqual({ groups: groups(["C"]) });
  },
);

it("keeps a nested list's baseline on its first immutable field edit", async () => {
  const store = createStateStore({ groups: [{ rows: ["A", "B"] }] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/groups/0/rows/0", value: "X" },
      },
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      previous,
      { groups: [{ rows: ["A", "C"] }] },
      store.getSnapshot(),
    ),
  ).toEqual({ groups: [{ rows: ["C"] }] });
});

it("retains compacted stream positions when a field write extends the array", async () => {
  const store = createStateStore({ rows: ["A", "B"] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      { action: "removeState", params: { statePath: "/rows", index: 0 } },
      { action: "setState", params: { statePath: "/rows/1", value: "Local" } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "C"] }, store.getSnapshot()),
  ).toEqual({ rows: ["C", "Local"] });
});

it("does not transfer nested edits to an identical survivor after an unkeyed removal", async () => {
  const group = () => ({ rows: ["A", "B"] });
  const initial = { groups: [group(), group()] };
  const store = createStateStore(initial);
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 1 },
      },
      {
        action: "pushState",
        params: { statePath: "/groups/0/rows", value: "B" },
      },
      { action: "removeState", params: { statePath: "/groups", index: 0 } },
    ],
    {},
    store,
  );
  const updated = { rows: ["A", "C"] };
  expect(
    rebaseState(initial, { groups: [group(), updated] }, store.getSnapshot()),
  ).toEqual({ groups: [updated] });
});

it("does not transfer compacted child positions to a different keyed parent", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const a = { id: "a", rows: ["a1", "a2"] };
  const b = { id: "b", rows: ["b1"] };
  const store = createStateStore({ groups: [a, b] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
      {
        action: "setState",
        params: { statePath: "/groups", value: { $computed: "reverse" } },
      },
    ],
    {},
    store,
    { functions: { reverse: () => [b, store.get("/groups/0")] } },
  );
  const updated = { ...b, rows: ["b2"] };
  expect(
    rebaseState(previous, { groups: [a, updated] }, store.getSnapshot(), spec),
  ).toEqual({ groups: [updated, { ...a, rows: ["a2"] }] });
});

it("does not treat a local list replacement as a longer stream prefix", async () => {
  const store = createStateStore({ rows: ["A"] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/rows", value: ["A", "Local"] },
      },
      { action: "pushState", params: { statePath: "/rows", value: "Extra" } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "B"] }, store.getSnapshot()),
  ).toEqual({ rows: ["A", "B", "Local", "Extra"] });
});

it.each([null, []])(
  "keeps a local append after clearing the list with %j",
  async (value) => {
    const previous = { rows: ["A"] };
    const store = createStateStore(previous);
    await dispatchActions(
      [
        { action: "setState", params: { statePath: "/rows", value } },
        { action: "pushState", params: { statePath: "/rows", value: "Local" } },
      ],
      {},
      store,
    );
    expect(rebaseState(previous, { rows: [] }, store.getSnapshot())).toEqual({
      rows: ["Local"],
    });
    expect(
      rebaseState(
        previous,
        { rows: ["Updated", "Added"] },
        store.getSnapshot(),
      ),
    ).toEqual({ rows: ["Added", "Local"] });
  },
);

it.each([true, false])(
  "keeps local lists initialized inside a cleared record (built-in: %s)",
  async (builtIn) => {
    const previous = { profile: { section: { rows: ["A"] } } };
    const store = createStateStore(previous);
    const added = { section: { rows: ["Local"] } };
    for (const value of [null, added]) {
      if (builtIn) {
        await dispatchActions(
          [{ action: "setState", params: { statePath: "/profile", value } }],
          {},
          store,
        );
      } else {
        const before = store.getSnapshot();
        store.set("/profile", value);
        carryStreamPositions(before, store.getSnapshot(), "/profile");
      }
    }
    const incoming = { profile: { section: { rows: ["Updated"] } } };
    expect(rebaseState(previous, incoming, store.getSnapshot())).toEqual({
      profile: added,
    });
  },
);

it.each([null, false, 0, "cleared", {}])(
  "does not restore streamed positions after clearing with %j and replacing a list",
  async (cleared) => {
    const previous = { rows: ["A"] };
    const store = createStateStore(previous);
    await dispatchActions(
      [
        { action: "setState", params: { statePath: "/rows", value: cleared } },
        {
          action: "setState",
          params: { statePath: "/rows", value: ["Local"] },
        },
      ],
      {},
      store,
    );
    expect(
      rebaseState(previous, { rows: ["Updated"] }, store.getSnapshot()),
    ).toEqual({ rows: ["Local"] });
  },
);

it.each([null, []])(
  "does not mistake a locally recreated row for a restart after clearing with %j",
  async (value) => {
    const previous = { rows: ["A"] };
    const store = createStateStore(previous);
    await dispatchActions(
      [
        { action: "setState", params: { statePath: "/rows", value } },
        { action: "pushState", params: { statePath: "/rows", value: "A" } },
        {
          action: "setState",
          params: { statePath: "/rows/0", value: "Local" },
        },
      ],
      {},
      store,
    );
    expect(
      rebaseState(previous, { rows: ["Updated"] }, store.getSnapshot()),
    ).toEqual({ rows: ["Local"] });
  },
);

it("keeps a local append when the stream initializes a missing array", async () => {
  const store = createStateStore({});
  await dispatchActions(
    [{ action: "pushState", params: { statePath: "/rows", value: "Local" } }],
    {},
    store,
  );
  expect(rebaseState({}, { rows: ["Added"] }, store.getSnapshot())).toEqual({
    rows: ["Added", "Local"],
  });
});

it("keeps a local replacement's extra row after removing the streamed row", async () => {
  const store = createStateStore({ rows: ["A"] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/rows", value: ["A", "Local"] },
      },
      { action: "removeState", params: { statePath: "/rows", index: 0 } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["Updated"] }, store.getSnapshot()),
  ).toEqual({ rows: ["Local"] });
});

it("retains a nested list's stream baseline through a containing object replacement", async () => {
  const store = createStateStore({ profile: { rows: ["A"] } });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/profile", value: { rows: ["A", "Local"] } },
      },
      {
        action: "removeState",
        params: { statePath: "/profile/rows", index: 0 },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      previous,
      { profile: { rows: ["Updated"] } },
      store.getSnapshot(),
    ),
  ).toEqual({ profile: { rows: ["Local"] } });
});

it.each(["/groups/0", "/groups"])(
  "keeps a nested list's baseline when replacing its keyed row via %s",
  async (path) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const group = (rows: string[]) => ({ id: "g", rows });
    const store = createStateStore({ groups: [group(["A"])] });
    const previous = store.getSnapshot();
    await dispatchActions(
      [
        {
          action: "setState",
          params: {
            statePath: path,
            value:
              path === "/groups"
                ? [group(["A", "Local"])]
                : group(["A", "Local"]),
          },
        },
        {
          action: "removeState",
          params: { statePath: "/groups/0/rows", index: 0 },
        },
      ],
      {},
      store,
    );
    expect(
      rebaseState(
        previous,
        { groups: [group(["Updated"])] },
        store.getSnapshot(),
        spec,
      ),
    ).toEqual({ groups: [group(["Local"])] });
  },
);

it.each(["B", "Edited"])(
  "preserves both paths' positions when assigning a tracked array containing %s",
  async (value) => {
    const store = createStateStore({ rows: ["A", "B"], other: ["X"] });
    const previous = store.getSnapshot();
    await dispatchActions(
      [
        { action: "setState", params: { statePath: "/other/0", value } },
        { action: "removeState", params: { statePath: "/rows", index: 0 } },
      ],
      {},
      store,
    );
    const before = store.getSnapshot();
    store.set("/rows", store.get("/other"));
    const current = store.getSnapshot();
    carryStreamPositions(before, current, "/rows");
    expect(current.rows).toBe(current.other);
    expect(
      rebaseState(previous, { rows: ["A", "C"], other: ["Y"] }, current),
    ).toEqual({ rows: ["C"], other: ["Y"] });
  },
);

it.each([true, false])(
  "treats reassignment after a local clear as a new write (reuse: %s)",
  (reuse) => {
    const initial = { rows: ["A", "B"] };
    const store = createStateStore(initial);
    const saved = ["X", "Y"];
    function write(value: string[]) {
      const before = store.getSnapshot();
      store.set("/rows", value);
      const after = store.getSnapshot();
      carryStreamPositions(before, after, "/rows");
      return after;
    }
    const first = write(saved);
    write([]);
    const latest = write(reuse ? saved : [...saved]);
    const incoming = { rows: ["A", "C"] };
    expect(rebaseState(initial, incoming, latest)).toEqual({
      rows: ["X", "Y"],
    });
    expect(rebaseState(initial, incoming, first)).toEqual({ rows: ["X", "C"] });
  },
);

it.each([null, false, 0, "cleared", {}])(
  "resets stale positions on lists reassigned after a %j clear",
  (value) => {
    const initial = { rows: ["A"] };
    const store = createStateStore(initial);
    const saved = ["Local"];
    for (const rows of [saved, value, saved]) {
      const before = store.getSnapshot();
      store.set("/rows", rows);
      carryStreamPositions(before, store.getSnapshot(), "/rows");
    }
    expect(
      rebaseState(initial, { rows: ["Updated"] }, store.getSnapshot()),
    ).toEqual({ rows: saved });
  },
);

it("resets stale positions on lists reassigned inside a parent record", () => {
  const initial = { profile: { rows: ["A", "B"] } };
  const store = createStateStore(initial);
  const saved = ["X", "Y"];
  for (const rows of [saved, [], saved]) {
    const before = store.getSnapshot();
    store.set("/profile", { rows });
    carryStreamPositions(before, store.getSnapshot(), "/profile");
  }
  expect(
    rebaseState(
      initial,
      { profile: { rows: ["A", "C"] } },
      store.getSnapshot(),
    ),
  ).toEqual({ profile: { rows: saved } });
});

it("keeps stream positions independent when stores share a list at the same path", async () => {
  const initial = { rows: ["A", "B"] };
  const a = createStateStore(initial);
  const b = createStateStore(initial);
  const remove = (index: number) => ({
    action: "removeState",
    params: { statePath: "/rows", index },
  });
  await dispatchActions([remove(0)], {}, a);
  await dispatchActions([remove(1)], {}, b);
  const previous = b.getSnapshot();
  b.set("/rows", a.get("/rows"));
  carryStreamPositions(previous, b.getSnapshot(), "/rows");
  expect(rebaseState(initial, { rows: ["C", "B"] }, b.getSnapshot())).toEqual({
    rows: ["C"],
  });
  expect(rebaseState(initial, { rows: ["C", "D"] }, a.getSnapshot())).toEqual({
    rows: ["D"],
  });
});

it.each([false, true])(
  "isolates aliased list history across parent replacements (sibling: %s)",
  async (sibling) => {
    const original = { id: "g", rows: ["X"] };
    const head = sibling ? [{ id: "h", rows: ["A", "B"] }] : [];
    const initial = { left: ["A", "B"], groups: [...head, original] };
    const store = createStateStore(initial);
    const path = sibling ? "/groups/0/rows" : "/left";
    await dispatchActions(
      [{ action: "removeState", params: { statePath: path, index: 0 } }],
      {},
      store,
    );
    const prefix = sibling ? [{ id: "h", rows: ["B"] }] : [];
    function replace(group: unknown) {
      const before = store.getSnapshot();
      store.set("/groups", [...prefix, group]);
      carryStreamPositions(before, store.getSnapshot(), "/groups");
    }
    replace({ id: "g", rows: store.get(path) });
    replace({ id: "g", title: "Edited", rows: ["B"] });
    const next = { ...initial, groups: [...head, { id: "g", rows: ["Y"] }] };
    expect(rebaseState(initial, next, store.getSnapshot()).groups).toEqual([
      ...prefix,
      { id: "g", title: "Edited", rows: ["Y"] },
    ]);
  },
);

it("does not share positions across paths that reference the same array", async () => {
  const store = createStateStore({ rows: ["A", "B"], other: ["X"] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/rows", index: 0 } }],
    {},
    store,
  );
  store.set("/other", store.get("/rows"));
  expect(
    rebaseState(previous, { ...previous, other: ["Y"] }, store.getSnapshot()),
  ).toEqual({ rows: ["B"], other: ["Y"] });
});

it("isolates compacted positions when sibling rows share a list", async () => {
  const store = createStateStore({
    groups: [{ rows: ["A", "B"] }, { rows: ["X"] }],
  });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
    ],
    {},
    store,
  );
  store.set("/groups/1/rows", store.get("/groups/0/rows"));
  expect(
    rebaseState(
      previous,
      { groups: [{ rows: ["A", "C"] }, { rows: ["Y"] }] },
      store.getSnapshot(),
    ),
  ).toEqual({ groups: [{ rows: ["C"] }, { rows: ["Y"] }] });
});

it("isolates a list alias after its original keyed parent is removed", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const a = { id: "a", rows: ["A", "B"] };
  const b = { id: "b", rows: ["X"] };
  const store = createStateStore({ groups: [a, b] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
    ],
    {},
    store,
  );
  store.set("/groups/1/rows", store.get("/groups/0/rows"));
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/groups", index: 0 } }],
    {},
    store,
  );
  const updated = { ...b, rows: ["Y"] };
  expect(
    rebaseState(previous, { groups: [a, updated] }, store.getSnapshot(), spec),
  ).toEqual({ groups: [updated] });
});

it("keeps compacted positions when a keyed parent moves before a later patch", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const a = { id: "a", rows: ["A", "B"] };
  const b = { id: "b", rows: ["X"] };
  const store = createStateStore({ groups: [a, b] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
    ],
    {},
    store,
  );
  const moved = { groups: [b, a] };
  const current = rebaseState(previous, moved, store.getSnapshot(), spec);
  expect(
    rebaseState(
      previous,
      { groups: [b, { ...a, rows: ["A", "C"] }] },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: [b, { id: "a", rows: ["C"] }] });
  expect(
    rebaseState(
      moved,
      { groups: [b, { ...a, rows: ["A", "C"] }] },
      current,
      spec,
    ),
  ).toEqual({ groups: [b, { id: "a", rows: ["C"] }] });
});

it("drops stale append positions when the fresh seed is then edited", async () => {
  const store = createStateStore({ rows: ["A"] });
  await dispatchActions(
    [{ action: "pushState", params: { statePath: "/rows", value: "B" } }],
    {},
    store,
  );
  const previous = structuredClone(store.getSnapshot());
  await dispatchActions(
    [{ action: "setState", params: { statePath: "/rows/0", value: "X" } }],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "C"] }, store.getSnapshot()),
  ).toEqual({ rows: ["X", "C"] });
});

it("keeps compacted positions after replacing a keyed list with a detached copy", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const group = (rows: string[]) => ({ id: "g", rows });
  const store = createStateStore({ groups: [group(["A", "B"])] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
      {
        action: "setState",
        params: { statePath: "/groups", value: [group(["B"])] },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      previous,
      { groups: [group(["A", "C"])] },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: [group(["C"])] });
});

it.each([false, true])(
  "retains removed positions across a detached copy (second removal: %s)",
  async (again) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const state = (title: string, rows: string[]) => ({
      groups: [{ id: "g", title, rows }],
    });
    const rows = again ? ["A", "B", "C"] : ["A", "B"];
    const store = createStateStore(state("Old", rows));
    const previous = store.getSnapshot();
    const remove = {
      action: "removeState",
      params: { statePath: "/groups/0/rows", index: 0 },
    };
    await dispatchActions([remove], {}, store);
    await dispatchActions(
      [
        {
          action: "setState",
          params: {
            statePath: "/groups",
            value: structuredClone(store.get("/groups")),
          },
        },
        ...(again ? [remove] : []),
      ],
      {},
      store,
    );
    const middle = state("New", rows);
    const current = rebaseState(previous, middle, store.getSnapshot(), spec);
    const updated = state("New", [...rows.slice(0, -1), "Updated"]);
    expect(rebaseState(middle, updated, current, spec)).toEqual(
      state("New", ["Updated"]),
    );
    expect(rebaseState(previous, updated, store.getSnapshot(), spec)).toEqual(
      state("New", ["Updated"]),
    );
  },
);

it.each([false, true])(
  "keeps nested removals through repeated detached copies (keyed: %s)",
  async (keyed) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const group = (rows: string[]) => ({ id: "g", rows });
    const head = keyed ? [] : [{ id: "x", rows: ["X"] }];
    const store = createStateStore({ groups: [...head, group(["A", "B"])] });
    const previous = store.getSnapshot();
    const copy = () => ({
      action: "setState",
      params: {
        statePath: "/groups",
        value: structuredClone(store.get("/groups")),
      },
    });
    await dispatchActions(
      [
        keyed
          ? copy()
          : {
              action: "removeState",
              params: { statePath: "/groups", index: 0 },
            },
        {
          action: "removeState",
          params: { statePath: "/groups/0/rows", index: 0 },
        },
      ],
      {},
      store,
    );
    await dispatchActions([copy()], {}, store);
    expect(
      rebaseState(
        previous,
        { groups: [...head, group(["A", "C"])] },
        store.getSnapshot(),
        keyed ? spec : undefined,
      ),
    ).toEqual({ groups: [group(["C"])] });
  },
);

it("retains compacted positions through an unrelated unkeyed parent append", async () => {
  const store = createStateStore({
    groups: [{ title: "Old", rows: ["A", "B"] }],
  });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
      {
        action: "setState",
        params: {
          statePath: "/groups",
          value: [{ title: "New", rows: ["B"] }],
        },
      },
    ],
    {},
    store,
  );
  const added = { title: "Other", rows: [] };
  const middle = { groups: [{ title: "Old", rows: ["A", "B"] }, added] };
  const current = rebaseState(previous, middle, store.getSnapshot());
  const updated = { groups: [{ title: "Old", rows: ["A", "C"] }, added] };
  expect(rebaseState(middle, updated, current)).toEqual({
    groups: [{ title: "New", rows: ["C"] }, added],
  });
});

it("retires removed positions across multiple changed keyed parent snapshots", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const groups = (title: string, rows: string[]) => [{ id: "g", title, rows }];
  const store = createStateStore({ groups: groups("Old", ["A", "B"]) });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/groups", value: groups("First", ["A", "B"]) },
      },
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
      {
        action: "setState",
        params: { statePath: "/groups", value: groups("Second", ["B"]) },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      previous,
      { groups: groups("Old", ["A", "C"]) },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: groups("Second", ["C"]) });
});

it("keeps the compacted inner list when replacing a matrix", async () => {
  const store = createStateStore({ rows: [["A", "B"]] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      { action: "removeState", params: { statePath: "/rows/0", index: 0 } },
      {
        action: "setState",
        params: { statePath: "/rows", value: [["B", "Local"]] },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: [["A", "C"]] }, store.getSnapshot()),
  ).toEqual({ rows: [["C", "Local"]] });
});

it("continues positional edits when a streamed spec drops the repeat key", () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/rows", key: "id" },
      },
    },
  };
  const state = (value: number) => ({ rows: [{ id: "a", value }] });
  const middle = rebaseState(state(1), state(2), state(1), spec);
  expect(rebaseState(state(2), state(3), middle)).toEqual(state(3));
});

it("starts a fresh stream from a whole-list replacement", async () => {
  const store = createStateStore({ rows: [{ v: "A" }] });
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/rows", value: [{ v: "A" }, { v: "B" }] },
      },
    ],
    {},
    store,
  );
  const local = store.getSnapshot();
  const incoming = { rows: [{ v: "A" }, { v: "C" }] };
  expect(rebaseState(structuredClone(local), incoming, local)).toEqual(
    incoming,
  );
});

it("composes removals separated by changed keyed parent snapshots", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const groups = (title: string, rows: string[]) => [{ id: "g", title, rows }];
  const store = createStateStore({ groups: groups("Old", ["A", "B", "C"]) });
  const previous = store.getSnapshot();
  const remove = {
    action: "removeState",
    params: { statePath: "/groups/0/rows", index: 0 },
  };
  await dispatchActions(
    [
      remove,
      {
        action: "setState",
        params: { statePath: "/groups", value: groups("First", ["B", "C"]) },
      },
      remove,
      {
        action: "setState",
        params: { statePath: "/groups", value: groups("Second", ["C"]) },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      previous,
      { groups: groups("Old", ["A", "B", "D"]) },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: groups("Second", ["D"]) });
});

it("retires consumed positions between keyed replacement and stream cycles", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const groups = (title: string, rows: string[]) => [{ id: "g", title, rows }];
  let previous = { groups: groups("Old", ["A", "B"]) };
  let store = createStateStore(previous);
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 0 },
      },
    ],
    {},
    store,
  );
  for (const [from, to] of [
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
  ]) {
    await dispatchActions(
      [
        {
          action: "setState",
          params: { statePath: "/groups", value: groups(from, [from]) },
        },
      ],
      {},
      store,
    );
    const incoming = { groups: groups("Old", ["A", to]) };
    const current = rebaseState(previous, incoming, store.getSnapshot(), spec);
    expect(current).toEqual({ groups: groups(from, [to]) });
    store = createStateStore(current);
    previous = incoming;
  }
});

it("keeps compacted positions when replacing a record and changing only its sibling field", async () => {
  const store = createStateStore({
    profile: { title: "Old", rows: ["A", "B"] },
  });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "removeState",
        params: { statePath: "/profile/rows", index: 0 },
      },
      {
        action: "setState",
        params: { statePath: "/profile", value: { title: "New", rows: ["B"] } },
      },
    ],
    {},
    store,
  );
  const incoming = { profile: { title: "Old", rows: ["A", "C"] } };
  expect(rebaseState(previous, incoming, store.getSnapshot())).toEqual({
    profile: { title: "New", rows: ["C"] },
  });
});

it.each([1, 2, 3])(
  "retains the removal before a fresh stream's first patch after %i appends",
  async (count) => {
    const values = ["A", "B", "C"];
    const store = createStateStore({ rows: values.slice(0, -count) });
    await dispatchActions(
      values.slice(-count).map((value) => ({
        action: "pushState",
        params: { statePath: "/rows", value },
      })),
      {},
      store,
    );
    const previous = structuredClone(store.getSnapshot());
    await dispatchActions(
      [{ action: "removeState", params: { statePath: "/rows", index: 0 } }],
      {},
      store,
    );
    expect(
      rebaseState(previous, { rows: ["A", "B", "D"] }, store.getSnapshot()),
    ).toEqual({ rows: ["B", "D"] });
  },
);

it("retains a fresh stream's positions through an edit followed by a removal", async () => {
  const store = createStateStore({ rows: ["A"] });
  await dispatchActions(
    [{ action: "pushState", params: { statePath: "/rows", value: "B" } }],
    {},
    store,
  );
  const previous = structuredClone(store.getSnapshot());
  await dispatchActions(
    [
      { action: "setState", params: { statePath: "/rows/0", value: "X" } },
      { action: "removeState", params: { statePath: "/rows", index: 0 } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "C"] }, store.getSnapshot()),
  ).toEqual({ rows: ["C"] });
});

it("composes independent removals even if the two nested baselines are identical", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const groups = (title: string, rows: string[]) => [{ id: "g", title, rows }];
  const store = createStateStore({ groups: groups("Old", ["A", "A", "A"]) });
  const previous = store.getSnapshot();
  const remove = {
    action: "removeState",
    params: { statePath: "/groups/0/rows", index: 0 },
  };
  await dispatchActions(
    [
      remove,
      {
        action: "pushState",
        params: { statePath: "/groups/0/rows", value: "A" },
      },
      {
        action: "setState",
        params: { statePath: "/groups", value: groups("New", ["A", "A", "A"]) },
      },
      remove,
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      previous,
      { groups: groups("Old", ["A", "A", "Z"]) },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: groups("New", ["Z", "A"]) });
});

it.each([{ id: "g", rows: null }, { id: "g" }, { id: "g", rows: false }])(
  "keeps a nested local addition after clearing its list via a parent: %j",
  async (cleared) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const groups = (value: string) => [{ id: "g", rows: [value] }];
    const initial = { groups: groups("A") };
    const store = createStateStore(initial);
    await dispatchActions(
      [
        {
          action: "setState",
          params: { statePath: "/groups", value: [cleared] },
        },
        {
          action: "setState",
          params: { statePath: "/groups", value: groups("Local") },
        },
      ],
      {},
      store,
    );
    expect(
      rebaseState(
        initial,
        { groups: groups("Updated") },
        store.getSnapshot(),
        spec,
      ),
    ).toEqual({ groups: groups("Local") });
  },
);

it.each([null, false, 0, "cleared"])(
  "keeps nested local additions after clearing an unkeyed record with %j",
  async (value) => {
    const state = (item: string) => ({ groups: [{ rows: [item] }] });
    const initial = state("A");
    const store = createStateStore(initial);
    await dispatchActions(
      [
        {
          action: "setState",
          params: { statePath: "/groups", value: [value] },
        },
        {
          action: "setState",
          params: { statePath: "/groups", value: state("Local").groups },
        },
      ],
      {},
      store,
    );
    expect(rebaseState(initial, state("Updated"), store.getSnapshot())).toEqual(
      state("Local"),
    );
  },
);

it("keeps a nested local addition after clearing a matrix row", async () => {
  const initial = { rows: [["A"]] };
  const store = createStateStore(initial);
  await dispatchActions(
    [
      { action: "setState", params: { statePath: "/rows", value: [null] } },
      {
        action: "setState",
        params: { statePath: "/rows", value: [["Local"]] },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(initial, { rows: [["Updated"]] }, store.getSnapshot()),
  ).toEqual({ rows: [["Local"]] });
});

it("keeps a locally cleared list when only the parent title streams", async () => {
  const store = createStateStore({ groups: [{ title: "Old", rows: ["A"] }] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/groups", value: [{ title: "Old", rows: null }] },
      },
    ],
    {},
    store,
  );
  const incoming = { groups: [{ title: "New", rows: ["A"] }] };
  expect(rebaseState(previous, incoming, store.getSnapshot())).toEqual({
    groups: [{ title: "New", rows: null }],
  });
});

it.each([1, 2, 3])(
  "keeps removals after starting a new stream following %i previous removals",
  async (count) => {
    const store = createStateStore({ rows: ["A", "B", "C", "D"] });
    const remove = {
      action: "removeState",
      params: { statePath: "/rows", index: 0 },
    };
    await dispatchActions(
      Array.from({ length: count }, () => remove),
      {},
      store,
    );
    const previous = structuredClone(store.getSnapshot());
    await dispatchActions([remove], {}, store);
    const rows = ["A", "B", "C", "E"].slice(count);
    expect(rebaseState(previous, { rows }, store.getSnapshot())).toEqual({
      rows: rows.slice(1),
    });
  },
);

it("keeps a local append and removal before a fresh stream's first patch", async () => {
  const store = createStateStore({ rows: ["A"] });
  const push = (value: string) => ({
    action: "pushState",
    params: { statePath: "/rows", value },
  });
  await dispatchActions([push("B")], {}, store);
  const previous = structuredClone(store.getSnapshot());
  await dispatchActions(
    [
      push("C"),
      { action: "removeState", params: { statePath: "/rows", index: 0 } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "D"] }, store.getSnapshot()),
  ).toEqual({ rows: ["D", "C"] });
});

it("keeps both removals at the same list length after restarting a stream", async () => {
  const store = createStateStore({ rows: ["A"] });
  const push = (value: string) => ({
    action: "pushState",
    params: { statePath: "/rows", value },
  });
  const remove = {
    action: "removeState",
    params: { statePath: "/rows", index: 0 },
  };
  await dispatchActions([push("B")], {}, store);
  const previous = structuredClone(store.getSnapshot());
  await dispatchActions([remove, push("Local"), remove], {}, store);
  expect(
    rebaseState(previous, { rows: ["A", "Updated"] }, store.getSnapshot()),
  ).toEqual({ rows: ["Local"] });
});

it.each(["/groups", "/groups/0/rows"])(
  "preserves a nested clear followed by a local replacement via %s",
  async (statePath) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const groups = (rows: string[]) => [{ id: "g", rows }];
    const store = createStateStore({ groups: groups(["A"]) });
    const previous = store.getSnapshot();
    await dispatchActions(
      [[], ["Local"]].map((rows) => ({
        action: "setState",
        params: {
          statePath,
          value: statePath === "/groups" ? groups(rows) : rows,
        },
      })),
      {},
      store,
    );
    expect(
      rebaseState(
        previous,
        { groups: groups(["Updated"]) },
        store.getSnapshot(),
        spec,
      ),
    ).toEqual({ groups: groups(["Local"]) });
  },
);

it.each([false, true])(
  "keeps the shared prefix after truncating and extending through keyed parent replacements (swapped lengths: %s)",
  async (swapLengths) => {
    const spec: Spec = {
      root: "list",
      elements: {
        list: {
          type: "Panel",
          props: {},
          repeat: { statePath: "/groups", key: "id" },
        },
      },
    };
    const group = (rows: string[]) => ({ id: "g", rows });
    const other = { id: "h", rows: ["Other"] };
    const moved = swapLengths ? { id: "h", rows: ["Other", "X"] } : other;
    const store = createStateStore({ groups: [group(["A", "B"]), other] });
    const previous = store.getSnapshot();
    await dispatchActions(
      [
        {
          action: "setState",
          params: { statePath: "/groups", value: [moved, group(["A"])] },
        },
        {
          action: "setState",
          params: {
            statePath: "/groups",
            value: [group(["A", "Local"]), other],
          },
        },
      ],
      {},
      store,
    );
    expect(
      rebaseState(
        previous,
        { groups: [group(["New", "Updated"]), other] },
        store.getSnapshot(),
        spec,
      ),
    ).toEqual({ groups: [group(["New", "Local"]), other] });
  },
);

it.each(["before", "after", "both"])(
  "preserves a nested removal when replacing an ancestor %s a parent write",
  async (order) => {
    const members = (title: string, rows: string[]) => [{ title, rows }];
    const group = (title: string, rows: string[]) => [
      { members: members(title, rows) },
    ];
    const previous = { groups: group("Old", ["A", "B"]) };
    const store = createStateStore(previous);
    const set = (statePath: string, value: unknown[]) => ({
      action: "setState",
      params: { statePath, value },
    });
    await dispatchActions(
      [
        ...(order === "after"
          ? []
          : [set("/groups", group("New", ["A", "B"]))]),
        {
          action: "removeState",
          params: { statePath: "/groups/0/members/0/rows", index: 0 },
        },
        set("/groups/0/members", members("Edited", ["B"])),
        ...(order === "before" ? [] : [set("/groups", group("Final", ["B"]))]),
      ],
      {},
      store,
    );
    const incoming = { groups: group("Old", ["A", "C"]) };
    expect(rebaseState(previous, incoming, store.getSnapshot())).toEqual({
      groups: group(order === "before" ? "Edited" : "Final", ["C"]),
    });
  },
);

it("keeps a nested truncation when a keyed parent moves past a sibling without a list", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const group = (rows: string[]) => ({ id: "a", rows });
  const other = { id: "b" };
  const initial = { groups: [group(["A", "B"]), other] };
  const store = createStateStore(initial);
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/groups", value: [other, group(["A"])] },
      },
      {
        action: "setState",
        params: { statePath: "/groups", value: [group(["A", "Local"]), other] },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      initial,
      { groups: [group(["A", "C"]), other] },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: [group(["A", "Local"]), other] });
});

it("keeps a truncation when a moved sibling omits its list in an intermediate replacement", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const group = (rows: string[]) => ({ id: "a", rows });
  const other = { id: "b", rows: ["X"] };
  const initial = { groups: [group(["A", "B"]), other] };
  const store = createStateStore(initial);
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/groups", value: [{ id: "b" }, group(["A"])] },
      },
      {
        action: "setState",
        params: { statePath: "/groups", value: [group(["A", "Local"]), other] },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      initial,
      { groups: [group(["A", "C"]), other] },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: [group(["A", "Local"]), other] });
});

it("keeps a nested truncation when the unkeyed parent is compacted before replacement", async () => {
  const previous = { groups: [{ rows: ["A"] }, { rows: ["B", "C"] }] };
  const store = createStateStore(previous);
  const added = { rows: ["X", "Y"] };
  const groups = [{ rows: ["Edited", "Local"] }, added];
  await dispatchActions(
    [
      {
        action: "setState",
        params: {
          statePath: "/groups",
          value: [{ rows: ["A"] }, { rows: ["Edited"] }],
        },
      },
      { action: "removeState", params: { statePath: "/groups", index: 0 } },
      { action: "pushState", params: { statePath: "/groups", value: added } },
      { action: "setState", params: { statePath: "/groups", value: groups } },
    ],
    {},
    store,
  );
  const incoming = { groups: [{ rows: ["A"] }, { rows: ["B", "Updated"] }] };
  expect(rebaseState(previous, incoming, store.getSnapshot())).toEqual({
    groups,
  });
});

it("keeps a nested truncation hidden by a keyed parent removal", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const group = (rows: string[]) => ({ id: "g", rows });
  const other = { id: "h", rows: ["X"] };
  const store = createStateStore({ groups: [other, group(["A", "B"])] });
  const initial = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/groups", value: [group(["A"])] },
      },
      {
        action: "setState",
        params: { statePath: "/groups", value: [group(["A", "Local"])] },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      initial,
      { groups: [other, group(["A", "C"])] },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: [group(["A", "Local"])] });
});

it("keeps a trailing nested removal between keyed replacements", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups", key: "id" },
      },
    },
  };
  const groups = (title: string, rows: string[]) => [{ id: "g", title, rows }];
  const store = createStateStore({ groups: groups("Old", ["A", "B"]) });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      {
        action: "setState",
        params: { statePath: "/groups", value: groups("First", ["A", "B"]) },
      },
      {
        action: "removeState",
        params: { statePath: "/groups/0/rows", index: 1 },
      },
      {
        action: "setState",
        params: {
          statePath: "/groups",
          value: groups("Second", ["A", "Local"]),
        },
      },
    ],
    {},
    store,
  );
  expect(
    rebaseState(
      previous,
      { groups: groups("Old", ["A", "Updated"]) },
      store.getSnapshot(),
      spec,
    ),
  ).toEqual({ groups: groups("Second", ["A", "Local"]) });
});

it("does not apply a stale removal when appending to a fresh stream seed", async () => {
  const store = createStateStore({ rows: ["A"] });
  const push = (value: string) => ({
    action: "pushState",
    params: { statePath: "/rows", value },
  });
  await dispatchActions(
    [
      push("B"),
      { action: "removeState", params: { statePath: "/rows", index: 0 } },
    ],
    {},
    store,
  );
  const previous = structuredClone(store.getSnapshot());
  await dispatchActions([push("Local")], {}, store);
  expect(rebaseState(previous, { rows: ["C"] }, store.getSnapshot())).toEqual({
    rows: ["C", "Local"],
  });
});

it("keeps a compacted row's stream position when the repeat key is removed", async () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/rows", key: "id" },
      },
    },
  };
  const state = (value: number) => ({
    rows: [
      { id: "a", value: 0 },
      { id: "b", value },
    ],
  });
  const store = createStateStore(state(1));
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/rows", index: 0 } }],
    {},
    store,
  );
  const middle = rebaseState(state(1), state(2), store.getSnapshot(), spec);
  expect(middle).toEqual({ rows: [{ id: "b", value: 2 }] });
  expect(rebaseState(state(2), state(3), middle)).toEqual({
    rows: [{ id: "b", value: 3 }],
  });
});

it("keeps a fresh stream's edited removal when a later append restores its length", async () => {
  const store = createStateStore({ rows: ["A"] });
  const push = (value: string) => ({
    action: "pushState",
    params: { statePath: "/rows", value },
  });
  await dispatchActions([push("B")], {}, store);
  const previous = structuredClone(store.getSnapshot());
  await dispatchActions(
    [
      { action: "setState", params: { statePath: "/rows/0", value: "X" } },
      { action: "removeState", params: { statePath: "/rows", index: 0 } },
      push("Local"),
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "C"] }, store.getSnapshot()),
  ).toEqual({ rows: ["C", "Local"] });
});

it.each([false, true])(
  "keeps edits to every survivor after a fresh seed, removal and append (also edit removed: %s)",
  async (editRemoved) => {
    const store = createStateStore({ rows: ["A"] });
    const push = (value: string) => ({
      action: "pushState",
      params: { statePath: "/rows", value },
    });
    await dispatchActions([push("B")], {}, store);
    const previous = structuredClone(store.getSnapshot());
    if (editRemoved) {
      await dispatchActions(
        [{ action: "setState", params: { statePath: "/rows/0", value: "Y" } }],
        {},
        store,
      );
    }
    await dispatchActions(
      [
        { action: "removeState", params: { statePath: "/rows", index: 0 } },
        { action: "setState", params: { statePath: "/rows/0", value: "X" } },
        push("Local"),
      ],
      {},
      store,
    );
    expect(
      rebaseState(previous, { rows: ["Changed", "B"] }, store.getSnapshot()),
    ).toEqual({ rows: ["X", "Local"] });
  },
);

it("tracks the active seed through a long run of local edits after a detached restart", async () => {
  const original = createStateStore({ rows: ["A", "B"] });
  const remove = {
    action: "removeState",
    params: { statePath: "/rows", index: 0 },
  };
  const push = (value: string) => ({
    action: "pushState",
    params: { statePath: "/rows", value },
  });
  await dispatchActions([remove, push("C")], {}, original);
  const previous = structuredClone(original.getSnapshot());
  const store = createStateStore(structuredClone(previous));
  await dispatchActions(
    [
      remove,
      push("D"),
      ...Array.from({ length: 100 }, (_, i) => ({
        action: "setState",
        params: { statePath: "/rows/0", value: String(i) },
      })),
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["Changed", "C"] }, store.getSnapshot()),
  ).toEqual({ rows: ["99", "D"] });
});

it("starts a fresh stream from the result of a list action", async () => {
  const store = createStateStore({ rows: ["A"] });
  await dispatchActions(
    [{ action: "pushState", params: { statePath: "/rows", value: "B" } }],
    {},
    store,
  );
  const current = store.getSnapshot();
  expect(
    rebaseState(structuredClone(current), { rows: ["A", "C"] }, current),
  ).toEqual({ rows: ["A", "C"] });
});

it("isolates list positions when an entire containing object is reused", async () => {
  const store = createStateStore({
    left: { rows: ["A", "B"] },
    right: { rows: ["X"] },
  });
  const previous = store.getSnapshot();
  await dispatchActions(
    [{ action: "removeState", params: { statePath: "/left/rows", index: 0 } }],
    {},
    store,
  );
  store.set("/right", store.get("/left"));
  expect(
    rebaseState(
      previous,
      { ...previous, right: { rows: ["Y"] } },
      store.getSnapshot(),
    ),
  ).toEqual({ left: { rows: ["B"] }, right: { rows: ["Y"] } });
});

it("does not reuse compacted positions when starting a new stream from an edited snapshot", () => {
  const local = rebaseState(
    { rows: ["A", "B"] },
    { rows: ["A", "B", "C"] },
    { rows: ["A"] },
  );
  expect(local).toEqual({ rows: ["A", "C"] });
  expect(
    rebaseState(structuredClone(local), { rows: ["A", "D"] }, local),
  ).toEqual({ rows: ["A", "D"] });
});

it("distinguishes a local replacement from a removed row with the same value", async () => {
  const store = createStateStore({ rows: ["A", "B"] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      { action: "removeState", params: { statePath: "/rows", index: 1 } },
      { action: "pushState", params: { statePath: "/rows", value: "B" } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: ["A", "C"] }, store.getSnapshot()),
  ).toEqual({ rows: ["A", "B"] });
});

it("matches appended unkeyed rows after a local removal", () => {
  const appended = { rows: ["A", "B", "C"] };
  const local = rebaseState({ rows: ["A", "B"] }, appended, { rows: ["A"] });
  expect(local).toEqual({ rows: ["A", "C"] });
  expect(rebaseState(appended, { rows: ["A", "B", "D"] }, local)).toEqual({
    rows: ["A", "D"],
  });
});

it("keeps compacted positions when a sibling field changes in the same patch", () => {
  const state = (title: string, rows: string[]) => ({
    profile: { title, rows },
  });
  const incoming = state("New", ["A", "B", "C"]);
  const local = rebaseState(
    state("Old", ["A", "B"]),
    incoming,
    state("Old", ["A"]),
  );
  expect(local).toEqual(state("New", ["A", "C"]));
  expect(rebaseState(incoming, state("New", ["A", "B", "D"]), local)).toEqual(
    state("New", ["A", "D"]),
  );
});

it.each([null, false, "cleared"])(
  "does not restore a cleared row (%s) on a streamed field removal",
  (row) => {
    const previous = { rows: [{ name: "Ada", role: "Reader" }] };
    expect(
      rebaseState(previous, { rows: [{ name: "Ada" }] }, { rows: [row] }),
    ).toEqual({ rows: [row] });
  },
);

it("applies the same field changes to cleared records inside and outside lists", () => {
  const record = { name: "Ada", profile: { role: "Reader" } };
  const state = (profile: unknown) => ({ profile, rows: [profile] });
  expect(
    rebaseState(
      state(record),
      state({ name: "Ada", profile: {} }),
      state(null),
    ),
  ).toEqual(state(null));
  expect(
    rebaseState(
      state(record),
      state({ name: "Grace", profile: {} }),
      state(null),
    ),
  ).toEqual(state({ name: "Grace" }));
});

it("keeps a locally cleared record when the stream appends a row", () => {
  expect(
    rebaseState(
      { rows: [{ name: "Ada" }] },
      { rows: [{ name: "Ada" }, { name: "Grace" }] },
      { rows: [null] },
    ),
  ).toEqual({ rows: [null, { name: "Grace" }] });
});

it("retains stream indices after compacting both levels of an array of arrays", async () => {
  const store = createStateStore({ rows: [["X"], ["A", "B"]] });
  const previous = store.getSnapshot();
  await dispatchActions(
    [
      { action: "removeState", params: { statePath: "/rows/1", index: 0 } },
      { action: "removeState", params: { statePath: "/rows", index: 0 } },
    ],
    {},
    store,
  );
  expect(
    rebaseState(previous, { rows: [["X"], ["A", "C"]] }, store.getSnapshot()),
  ).toEqual({ rows: [["C"]] });
});

it("keeps local edits inside arrays of arrays", () => {
  expect(
    rebaseState(
      { rows: [[1], [2]] },
      { rows: [[1], [3]] },
      { rows: [[9], [2]] },
    ),
  ).toEqual({ rows: [[9], [3]] });
});

it("visits a shared subtree once per repeat scope when rebasing", () => {
  let reads = 0;
  const elements: Spec["elements"] = {
    root: {
      type: "Panel",
      props: {},
      visible: false,
      children: ["left", "right"],
    },
    leaf: {
      type: "Panel",
      props: {},
      get repeat() {
        reads++;
        return { statePath: { $item: "rows" }, key: "id" };
      },
    },
  };
  let children = ["leaf"];
  for (let i = 0; i < 10; i++) {
    const level = [`a${i}`, `b${i}`];
    for (const id of level) {
      elements[id] = { type: "Panel", props: {}, children };
    }
    children = level;
  }
  for (const id of ["left", "right"]) {
    elements[id] = {
      type: "Panel",
      props: {},
      repeat: { statePath: `/${id}` },
      children,
    };
  }
  const a = { id: "a", label: "A" };
  const b = { id: "b", label: "B" };
  const edit = { ...a, label: "Edited" };
  const state = (rows: (typeof a)[]) => ({
    left: [{ rows }],
    right: [{ rows }],
  });
  expect(
    rebaseState(state([a, b]), state([b, a]), state([edit, b]), {
      root: "root",
      elements,
    }),
  ).toEqual(state([b, edit]));
  expect(reads).toBe(2);
});

it("does not expand a branching repeat graph below an empty list", () => {
  let reads = 0;
  const elements: Spec["elements"] = {};
  let children: string[] = [];
  for (let i = 0; i < 10; i++) {
    const level = ["left", "right"].map((field) => {
      const id = `${field}${i}`;
      elements[id] = {
        type: "Panel",
        props: {},
        children,
        get repeat() {
          reads++;
          return { statePath: { $item: field }, key: "id" };
        },
      };
      return id;
    });
    children = level;
  }
  elements.root = {
    type: "Panel",
    props: {},
    children,
    repeat: { statePath: "/groups" },
  };
  const previous = { groups: [], other: [0] };
  const next = { groups: [], other: [1] };
  expect(
    rebaseState(previous, next, previous, { root: "root", elements }),
  ).toEqual(next);
  expect(reads).toBeLessThanOrEqual(20);
});

it("applies an absolute repeat key only to the specified array index", () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups/0/rows", key: "id" },
      },
    },
  };
  const a = { id: "a", name: "Guest" };
  const b = { id: "b", name: "Guest" };
  const edited = { ...a, name: "Ada" };
  const state = (rows: (typeof a)[]) => ({ groups: [{ rows }, { rows }] });
  expect(
    rebaseState(state([a, b]), state([b, a]), state([edited, b]), spec),
  ).toEqual({
    groups: [{ rows: [b, edited] }, { rows: [{ ...b, name: "Ada" }, a] }],
  });
});

it("matches a literal asterisk in an absolute repeat path exactly", () => {
  const spec: Spec = {
    root: "list",
    elements: {
      list: {
        type: "Panel",
        props: {},
        repeat: { statePath: "/groups/*", key: "id" },
      },
    },
  };
  const a = { id: "a", name: "Guest" };
  const b = { id: "b", name: "Guest" };
  const edited = { ...a, name: "Ada" };
  const state = (rows: (typeof a)[]) => ({ groups: { "*": rows, "0": rows } });
  expect(
    rebaseState(state([a, b]), state([b, a]), state([edited, b]), spec),
  ).toEqual({ groups: { "*": [b, edited], "0": [{ ...b, name: "Ada" }, a] } });
});

it("rebases keyed nested repeats across edits, removals and local appends", () => {
  const spec: Spec = {
    root: "outer",
    elements: {
      outer: {
        type: "Panel",
        props: {},
        children: ["inner"],
        repeat: { statePath: "/groups", key: "code" },
      },
      inner: {
        type: "Panel",
        props: {},
        repeat: { statePath: { $item: "members" }, key: "name" },
      },
    },
  };
  const ada = { name: "Ada", active: false };
  const grace = { name: "Grace", active: false };
  const local = { name: "Lin", active: true };
  const added = { name: "Pat", active: false };
  const group = (members: (typeof ada)[]) => ({
    groups: [{ code: "a", members }],
  });
  const edited = { ...ada, active: true };
  expect(
    rebaseState(
      group([ada, grace]),
      group([added, { ...ada }, grace]),
      group([edited, local]),
      spec,
    ),
  ).toEqual(group([added, edited, local]));
});

it("resolves stable keys and item paths inside an enclosing repeat", () => {
  const row = { id: "a" };
  const stateModel = { groups: [{ people: [row] }] };
  const repeat = { statePath: { $item: "people" }, key: "id" };
  expect(resolveRepeatRows(repeat, { stateModel })).toEqual([]);
  expect(
    resolveRepeatRows(repeat, { stateModel, repeatBasePath: "/groups/0" }),
  ).toMatchObject([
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
