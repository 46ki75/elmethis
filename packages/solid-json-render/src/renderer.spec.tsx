import {
  createSpecStreamCompiler,
  createStateStore,
  defineCatalog,
  defineDirective,
  type Spec,
} from "@json-render/core";
import { fireEvent, render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { catalog, counter, example, people } from "./example";
import { createRenderer, Renderer, schema } from "./index";

describe("[CSR] Renderer", () => {
  it("renders a catalog spec and reacts to custom and built-in actions", () => {
    expect(catalog.validate(counter).success).toBe(true);
    const view = render(() => <Renderer {...example} spec={counter} />);
    expect(view.queryByText("Reset")).toBeNull();
    fireEvent.click(view.getByText("Increment"));
    flush();
    expect(view.getByText("1")).toBeTruthy();
    fireEvent.click(view.getByText("Reset"));
    flush();
    expect(view.getByText("0")).toBeTruthy();
    expect(view.queryByText("Reset")).toBeNull();
  });

  it("reconciles appended and removed child ids in a stream", () => {
    const compiler = createSpecStreamCompiler<Spec>({
      ...counter,
      elements: {
        ...counter.elements,
        card: { ...counter.elements.card, children: ["value"] },
      },
    });
    const [spec, update] = createSignal(compiler.getResult());
    const view = render(() => <Renderer {...example} spec={spec()} loading />);
    const value = view.getByText("0");
    update(
      compiler.push(
        '{"op":"add","path":"/elements/card/children/-","value":"add"}\n',
      ).result,
    );
    flush();
    expect(view.getByText("0")).toBe(value);
    expect(view.getByText("Increment")).toBeTruthy();
    update(
      compiler.push('{"op":"remove","path":"/elements/card/children/1"}\n')
        .result,
    );
    flush();
    expect(view.queryByText("Increment")).toBeNull();
  });

  it("accepts streamed state patches without resetting unrelated edits", () => {
    const compiler = createSpecStreamCompiler<Spec>({
      ...counter,
      state: { count: 0, title: "Counter" },
      elements: {
        ...counter.elements,
        card: {
          ...counter.elements.card,
          props: { title: { $state: "/title" } },
        },
      },
    });
    const [spec, update] = createSignal(compiler.getResult());
    const view = render(() => <Renderer {...example} spec={spec()} loading />);
    fireEvent.click(view.getByText("Increment"));
    flush();
    update(
      compiler.push(
        '{"op":"replace","path":"/state/title","value":"New title"}\n',
      ).result,
    );
    flush();
    expect(view.getByText("New title")).toBeTruthy();
    expect(view.getByText("1")).toBeTruthy();
  });

  it("advances the stream baseline even when a removed field was already cleared locally", () => {
    const compiler = createSpecStreamCompiler<Spec>({
      ...counter,
      state: { count: 0, profile: { title: "Original" } },
      elements: {
        ...counter.elements,
        card: {
          ...counter.elements.card,
          props: { title: { $state: "/profile/title" } },
        },
      },
    });
    const [spec, update] = createSignal(compiler.getResult());
    const view = render(() => (
      <Renderer
        {...example}
        spec={spec()}
        handlers={{ increment: (_, store) => store.set("/profile", null) }}
      />
    ));
    fireEvent.click(view.getByText("Increment"));
    flush();
    update(
      compiler.push('{"op":"remove","path":"/state/profile/title"}\n').result,
    );
    flush();
    expect(view.queryByText("Original")).toBeNull();
    update(
      compiler.push(
        '{"op":"add","path":"/state/profile/title","value":"Original"}\n',
      ).result,
    );
    flush();
    expect(view.getByText("Original")).toBeTruthy();
  });

  it("notifies action subscribers of stream patches without echoing host edits", () => {
    const compiler = createSpecStreamCompiler<Spec>(structuredClone(counter));
    const [spec, update] = createSignal(compiler.getResult());
    const listener = vi.fn<(value: unknown) => void>();
    const onStateChange = vi.fn();
    const view = render(() => (
      <Renderer
        {...example}
        spec={spec()}
        onStateChange={onStateChange}
        handlers={{
          increment: (_, store) =>
            store.subscribe(() => listener(store.get("/count"))),
        }}
      />
    ));
    fireEvent.click(view.getByText("Increment"));
    update(
      compiler.push('{"op":"replace","path":"/state/count","value":2}\n')
        .result,
    );
    flush();
    expect(listener).toHaveBeenCalledExactlyOnceWith(2);
    expect(onStateChange).not.toHaveBeenCalled();
  });

  it("publishes local writes made by a subscriber during a stream patch", () => {
    const compiler = createSpecStreamCompiler<Spec>(structuredClone(counter));
    const [spec, update] = createSignal(compiler.getResult());
    const onStateChange = vi.fn();
    const view = render(() => (
      <Renderer
        {...example}
        spec={spec()}
        onStateChange={onStateChange}
        handlers={{
          increment: (_, store) =>
            store.subscribe(() => {
              if (store.get("/count") === 2 && !store.get("/derived")) {
                store.set("/derived", true);
              }
            }),
        }}
      />
    ));
    fireEvent.click(view.getByText("Increment"));
    update(
      compiler.push('{"op":"replace","path":"/state/count","value":2}\n')
        .result,
    );
    flush();
    expect(onStateChange).toHaveBeenCalledExactlyOnceWith({
      count: 2,
      derived: true,
    });
  });

  it("keeps pending actions connected when a state patch arrives", async () => {
    const compiler = createSpecStreamCompiler<Spec>(structuredClone(counter));
    const [spec, update] = createSignal(compiler.getResult());
    let finish!: () => void;
    const pending = new Promise<void>((resolve) => {
      finish = resolve;
    });
    const view = render(() => (
      <Renderer
        {...example}
        spec={spec()}
        handlers={{
          increment: async (_, store) => {
            await pending;
            store.set("/count", 1);
          },
        }}
      />
    ));
    fireEvent.click(view.getByText("Increment"));
    update(
      compiler.push('{"op":"add","path":"/state/title","value":"New"}\n')
        .result,
    );
    flush();
    finish();
    await pending;
    flush();
    expect(view.getByText("1")).toBeTruthy();
  });

  it("applies a nested state patch without clobbering edits in the same object", () => {
    const compiler = createSpecStreamCompiler<Spec>({
      root: "panel",
      state: { profile: { name: "Ada", role: "Reader" } },
      elements: {
        panel: {
          type: "Card",
          props: { title: { $state: "/profile/role" } },
          children: ["edit"],
        },
        edit: {
          type: "Field",
          props: { label: "Name", value: { $bindState: "/profile/name" } },
        },
      },
    });
    const [spec, update] = createSignal(compiler.getResult());
    const view = render(() => <Renderer {...example} spec={spec()} loading />);
    const field = view.getByRole("textbox");
    fireEvent.input(field, { target: { value: "Grace" } });
    flush();
    update(
      compiler.push(
        '{"op":"replace","path":"/state/profile/role","value":"Editor"}\n',
      ).result,
    );
    flush();
    expect(view.getByText("Editor")).toBeTruthy();
    expect(field).toHaveProperty("value", "Grace");
  });

  it("binds a catalog once, resolves computed expressions and applies prop defaults", () => {
    const simple = defineCatalog(schema, {
      components: {
        Name: {
          props: z.object({
            name: z.string(),
            prefix: z.string().default("Hi"),
          }),
        },
      },
      actions: {},
    });
    const Greeting = createRenderer(simple, {
      Name: (ctx) => (
        <p>
          {ctx.props.prefix} {ctx.props.name}
        </p>
      ),
    });
    const spec: Spec = {
      root: "name",
      state: { first: "Ada" },
      elements: {
        name: {
          type: "Name",
          props: {
            name: { $computed: "upper", args: { value: { $state: "/first" } } },
          },
        },
      },
    };
    const store = createStateStore(spec.state);
    const upper = vi.fn((args: Record<string, unknown>) =>
      String(args.value).toUpperCase(),
    );
    const view = render(() => (
      <Greeting spec={spec} store={store} functions={{ upper }} />
    ));
    expect(view.getByText("Hi ADA")).toBeTruthy();
    upper.mockClear();
    store.set("/unrelated", 1);
    flush();
    expect(upper).not.toHaveBeenCalled();
    store.set("/first", "Grace");
    flush();
    expect(view.getByText("Hi GRACE")).toBeTruthy();
  });

  it("resolves custom directives in props and visibility", () => {
    const flag = defineDirective({
      name: "$flag",
      schema: z.object({ $flag: z.string() }),
      resolve: (value, ctx) => ctx.stateModel[value.$flag],
    });
    const store = createStateStore({ enabled: false, label: "Custom" });
    const spec: Spec = {
      root: "label",
      elements: {
        label: {
          type: "Text",
          props: { text: { $flag: "label" } },
          visible: { $value: { $flag: "enabled" } },
        },
      },
    };
    const view = render(() => (
      <Renderer {...example} spec={spec} directives={[flag]} store={store} />
    ));
    expect(view.queryByText("Custom")).toBeNull();
    store.set("/enabled", true);
    flush();
    expect(view.getByText("Custom")).toBeTruthy();
  });

  it("retains unkeyed stream positions through local bound edits", () => {
    const compiler = createSpecStreamCompiler<Spec>({
      root: "list",
      state: { rows: ["Ada", "Grace"] },
      elements: {
        list: {
          type: "Card",
          props: { title: "Team" },
          repeat: { statePath: "/rows" },
          children: ["field", "remove"],
        },
        field: {
          type: "Field",
          props: { label: "Name", value: { $bindItem: "" } },
        },
        remove: {
          type: "Button",
          props: { label: "Remove" },
          on: {
            press: {
              action: "removeState",
              params: { statePath: "/rows", index: { $index: true } },
            },
          },
        },
      },
    });
    const [spec, update] = createSignal(compiler.getResult());
    const view = render(() => <Renderer {...example} spec={spec()} />);
    fireEvent.click(view.getAllByText("Remove")[1]);
    flush();
    update(
      compiler.push('{"op":"add","path":"/state/rows/-","value":"Lin"}\n')
        .result,
    );
    flush();
    fireEvent.input(view.getAllByRole("textbox")[0], {
      target: { value: "Lovelace" },
    });
    flush();
    update(
      compiler.push('{"op":"replace","path":"/state/rows/2","value":"Linus"}\n')
        .result,
    );
    flush();
    const inputs = view.getAllByRole("textbox");
    expect(inputs[0]).toHaveValue("Lovelace");
    expect(inputs[1]).toHaveValue("Linus");
  });

  it("keeps existing edits as more repeat rows stream in", () => {
    const compiler = createSpecStreamCompiler<Spec>(structuredClone(people));
    const [spec, update] = createSignal(compiler.getResult());
    const view = render(() => <Renderer {...example} spec={spec()} loading />);
    const first = view.getAllByRole("textbox")[0];
    fireEvent.input(first, { target: { value: "Lovelace" } });
    flush();
    update(
      compiler.push(
        '{"op":"add","path":"/state/people/-","value":{"id":"c","name":"Katherine"}}\n',
      ).result,
    );
    flush();
    expect(view.getByText("Hello, Katherine!")).toBeTruthy();
    expect(view.getAllByRole("textbox")[0]).toBe(first);
    expect(view.getByText("Hello, Lovelace!")).toBeTruthy();
  });

  it("preserves local edits by the repeat key when streaming reordered rows", () => {
    const compiler = createSpecStreamCompiler<Spec>({
      root: "list",
      state: {
        people: [
          { key: "A", name: "Guest" },
          { key: "B", name: "Guest" },
        ],
      },
      elements: {
        ...people.elements,
        list: {
          ...people.elements.list,
          repeat: { statePath: "/people", key: "key" },
        },
      },
    });
    const [spec, update] = createSignal(compiler.getResult());
    const view = render(() => <Renderer {...example} spec={spec()} />);
    const first = view.getAllByRole("textbox")[0];
    fireEvent.input(first, { target: { value: "Lovelace" } });
    flush();
    update(
      compiler.push(
        '{"op":"move","from":"/state/people/0","path":"/state/people/1"}\n',
      ).result,
    );
    flush();
    const inputs = view.getAllByRole("textbox");
    expect(inputs[0]).toHaveValue("Guest");
    expect(inputs[1]).toBe(first);
    expect(inputs[1]).toHaveValue("Lovelace");
  });

  it("targets live keyed bindings before a pending reorder commits", () => {
    const store = createStateStore(people.state);
    const view = render(() => (
      <Renderer {...example} spec={people} store={store} />
    ));
    const first = view.getAllByRole("textbox")[0];
    store.set("/people", [
      { id: "b", name: "Grace" },
      { id: "a", name: "Ada" },
    ]);
    fireEvent.input(first, { target: { value: "Lovelace" } });
    expect(store.get("/people/0/name")).toBe("Grace");
    expect(store.get("/people/1/name")).toBe("Lovelace");
    flush();
  });

  it("updates repeated bindings after a keyed reorder without remounting rows", () => {
    const store = createStateStore(people.state);
    const view = render(() => (
      <Renderer {...example} spec={people} store={store} />
    ));
    const first = view.getAllByRole("textbox")[0];
    store.set("/people", [
      { id: "b", name: "Grace" },
      { id: "a", name: "Ada" },
    ]);
    flush();
    expect(view.getAllByRole("textbox")[1]).toBe(first);
    fireEvent.input(first, { target: { value: "Lovelace" } });
    flush();
    expect(store.get("/people/1/name")).toBe("Lovelace");
    expect(view.getByText("Hello, Lovelace!")).toBeTruthy();
  });

  it("preserves the source index when filtering a nested repeat", () => {
    const spec: Spec = {
      root: "outer",
      state: { groups: [{ rows: [{ enabled: false }, { enabled: true }] }] },
      elements: {
        outer: {
          type: "Card",
          props: { title: "Groups" },
          repeat: { statePath: "/groups" },
          children: ["inner"],
        },
        inner: {
          type: "Card",
          props: { title: "Rows" },
          repeat: { statePath: { $item: "rows" } },
          visible: { $item: "enabled" },
          children: ["row"],
        },
        row: { type: "Text", props: { text: { $index: true } } },
      },
    };
    const view = render(() => <Renderer {...example} spec={spec} />);
    expect(view.queryByText("0")).toBeNull();
    expect(view.getByText("1")).toBeTruthy();
  });

  it("accepts a missing root and late children, skips cycles, and uses only registered components", () => {
    const [spec, update] = createSignal<Spec | null>(null);
    const view = render(() => (
      <Renderer
        {...example}
        spec={spec()}
        fallback={(ctx) => <i>{ctx.element.type}</i>}
      />
    ));
    expect(view.container.textContent).toBe("");
    update({
      root: "root",
      elements: {
        root: {
          type: "Card",
          props: { title: "Safe" },
          children: ["root", "missing", "unknown", "badProps"],
          slots: { footer: ["tail"] },
        },
        unknown: { type: "constructor", props: {} },
        badProps: { type: "Button", props: { label: 42 } },
        tail: { type: "Text", props: { text: "Footer" } },
      },
    });
    flush();
    expect(view.getByText("constructor")).toBeTruthy();
    expect(view.getByText("Footer")).toBeTruthy();
    expect(view.queryByRole("button")).toBeNull();
    update(counter);
    flush();
    expect(view.getByText("Increment")).toBeTruthy();
    expect(view.queryByText("Footer")).toBeNull();
  });

  it("resolves event arrays in order against live state and respects confirmation", async () => {
    const store = createStateStore({ count: 1 });
    const confirm = vi.fn(() => false);
    const report = vi.fn();
    const spec: Spec = {
      root: "button",
      elements: {
        button: {
          type: "Button",
          props: { label: "Run" },
          on: {
            press: [
              { action: "increment", params: { by: 2 } },
              {
                action: "report",
                params: { count: { $state: "/count" } },
                onSuccess: { set: { "/done": true } },
              },
              {
                action: "increment",
                params: { by: 3 },
                confirm: { title: "Sure?", message: "Increase again?" },
              },
            ],
          },
        },
      },
    };
    const view = render(() => (
      <Renderer
        {...example}
        spec={spec}
        store={store}
        onAction={report}
        confirm={confirm}
      />
    ));
    fireEvent.click(view.getByRole("button"));
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledOnce());
    expect(report).toHaveBeenCalledExactlyOnceWith("report", { count: 3 });
    expect(store.get("/count")).toBe(3);
    expect(store.get("/done")).toBe(true);
  });

  it("uses one external store for rendering, subscriptions and event handlers", () => {
    const view = render(() => (
      <Renderer
        {...example}
        spec={counter}
        store={createStateStore({ count: 4 })}
      />
    ));
    fireEvent.click(view.getByText("Increment"));
    flush();
    expect(view.getByText("5")).toBeTruthy();
  });

  it("detaches subscriptions when the store changes and on unmount", () => {
    const first = createStateStore({ count: 10 });
    const second = createStateStore({ count: 20 });
    const [current, replace] = createSignal(first);
    const onStateChange = vi.fn();
    const view = render(() => (
      <Renderer
        {...example}
        spec={counter}
        store={current()}
        onStateChange={onStateChange}
      />
    ));
    expect(view.getByText("10")).toBeTruthy();
    replace(second);
    flush();
    first.set("/count", 11);
    second.set("/count", 21);
    flush();
    expect(view.getByText("21")).toBeTruthy();
    view.unmount();
    second.set("/count", 22);
    expect(onStateChange).toHaveBeenCalledExactlyOnceWith({ count: 21 });
  });
});
