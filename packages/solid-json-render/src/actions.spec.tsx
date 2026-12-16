import {
  createStateStore,
  type ActionBinding,
  type Spec,
} from "@json-render/core";
import { fireEvent, render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { expect, it, vi } from "vitest";

import { counter, example } from "./example";
import { Renderer } from "./index";

function button(press: ActionBinding | ActionBinding[]): Spec {
  return {
    root: "add",
    elements: { add: { ...counter.elements.add, on: { press } } },
  };
}

it("runs watchers in order on changes only, until the element unmounts", async () => {
  const store = createStateStore({ count: 0, profile: { name: "Ada" } });
  const report = vi.fn();
  const spec: Spec = {
    root: "field",
    elements: {
      field: {
        type: "Field",
        props: { label: "Name", value: { $bindState: "/profile/name" } },
        watch: {
          "/profile/name": [
            { action: "increment", params: { by: 1 } },
            {
              action: "report",
              params: {
                name: { $state: "/profile/name" },
                count: { $state: "/count" },
              },
            },
          ],
        },
      },
    },
  };
  const view = render(() => (
    <Renderer {...example} spec={spec} store={store} onAction={report} />
  ));
  expect(store.get("/count")).toBe(0);
  fireEvent.input(view.getByRole("textbox"), { target: { value: "Grace" } });
  await vi.waitFor(() =>
    expect(report).toHaveBeenCalledExactlyOnceWith("report", {
      name: "Grace",
      count: 1,
    }),
  );
  view.unmount();
  store.set("/profile/name", "Katherine");
  flush();
  expect(store.get("/count")).toBe(1);
});

it("watches a missing path through creation, nested changes and removal", () => {
  const store = createStateStore();
  const report = vi.fn();
  const spec: Spec = {
    root: "label",
    elements: {
      label: {
        type: "Text",
        props: { text: "Profile" },
        watch: { "/profile": { action: "report" } },
      },
    },
  };
  render(() => (
    <Renderer {...example} spec={spec} store={store} onAction={report} />
  ));
  expect(report).not.toHaveBeenCalled();
  store.set("/profile", { name: "Ada" });
  flush();
  expect(report).toHaveBeenCalledTimes(1);
  store.set("/profile/name", "Grace");
  flush();
  expect(report).toHaveBeenCalledTimes(2);
  store.set("/profile", undefined);
  flush();
  expect(report).toHaveBeenCalledTimes(3);
});

it("establishes a new watch baseline when switching stores", () => {
  const [store, replace] = createSignal(createStateStore({ count: 1 }));
  const report = vi.fn();
  const spec: Spec = {
    root: "label",
    elements: {
      label: {
        type: "Text",
        props: { text: { $state: "/count" } },
        watch: { "/count": { action: "report" } },
      },
    },
  };
  render(() => (
    <Renderer {...example} spec={spec} store={store()} onAction={report} />
  ));
  const next = createStateStore({ count: 2 });
  replace(next);
  flush();
  expect(report).not.toHaveBeenCalled();
  next.set("/count", 3);
  flush();
  expect(report).toHaveBeenCalledOnce();
});

it("only watches while the resolved component props are valid", () => {
  const store = createStateStore({ label: 42, count: 0 });
  const report = vi.fn();
  const spec: Spec = {
    root: "button",
    elements: {
      button: {
        type: "Button",
        props: { label: { $state: "/label" } },
        watch: { "/count": { action: "report" } },
      },
    },
  };
  const view = render(() => (
    <Renderer {...example} spec={spec} store={store} onAction={report} />
  ));
  expect(view.queryByRole("button")).toBeNull();
  store.set("/count", 1);
  flush();
  expect(report).not.toHaveBeenCalled();
  store.set("/label", "Ready");
  flush();
  expect(view.getByRole("button")).toBeTruthy();
  store.set("/count", 2);
  flush();
  expect(report).toHaveBeenCalledOnce();
  store.update({ "/label": false, "/count": 3 });
  flush();
  expect(report).toHaveBeenCalledOnce();
});

it("checks action parameters at dispatch and runs failure handlers", async () => {
  const store = createStateStore({ count: 10 });
  const spec = button({
    action: "increment",
    params: { by: "not a number" },
    onError: { set: { "/error": "$error.message" } },
  });
  const view = render(() => (
    <Renderer {...example} spec={spec} store={store} />
  ));
  fireEvent.click(view.getByRole("button"));
  await vi.waitFor(() =>
    expect(store.get("/error")).toEqual(expect.any(String)),
  );
  expect(store.get("/count")).toBe(10);
});

it("appends an item and clears the field before removing another entry", async () => {
  const store = createStateStore({ rows: [{ id: "first" }], draft: "New row" });
  const spec = button([
    {
      action: "pushState",
      params: {
        statePath: "/rows",
        clearStatePath: "/draft",
        value: { id: "$id", label: { $state: "/draft" } },
      },
    },
    { action: "removeState", params: { statePath: "/rows", index: 0 } },
  ]);
  const view = render(() => (
    <Renderer {...example} spec={spec} store={store} />
  ));
  fireEvent.click(view.getByRole("button"));
  await vi.waitFor(() => expect(store.get("/rows")).toHaveLength(1));
  expect(store.get("/rows/0/label")).toBe("New row");
  expect(store.get("/rows/0/id")).toEqual(expect.any(String));
  expect(store.get("/rows/0/id")).not.toBe("$id");
  expect(store.get("/draft")).toBe("");
});

it("prevents the native event synchronously when a binding requests it", () => {
  const spec = button({
    action: "increment",
    params: { by: 1 },
    preventDefault: true,
  });
  const view = render(() => (
    <Renderer {...example} spec={spec} state={{ count: 0 }} />
  ));
  expect(fireEvent.click(view.getByRole("button"))).toBe(false);
});

it("never dispatches inherited handlers or unconfirmed actions", async () => {
  const onError = vi.fn();
  const spec = button([
    {
      action: "increment",
      params: { by: 1 },
      confirm: { title: "Confirm", message: "Add one?" },
    },
    { action: "constructor" },
  ]);
  const store = createStateStore({ count: 0 });
  const view = render(() => (
    <Renderer
      {...example}
      handlers={{ ...example.handlers }}
      spec={spec}
      store={store}
      onError={onError}
    />
  ));
  fireEvent.click(view.getByRole("button"));
  await vi.waitFor(() =>
    expect(onError).toHaveBeenCalledExactlyOnceWith(
      new Error("Unknown action: constructor"),
    ),
  );
  expect(store.get("/count")).toBe(0);
});
