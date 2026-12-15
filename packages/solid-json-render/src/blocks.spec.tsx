import { elmethisBlockCatalog, type Spec } from "@elmethis/json-render";
import { createStateStore } from "@json-render/core";
import { fireEvent, render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, it } from "vitest";

import { elmethisBlockRegistry as registry } from "./blocks";
import {
  CodeAndMath,
  MediaAndEmbeds,
  NotionPage,
  TablesAndTabs,
} from "./blocks.stories";
import { Renderer } from "./index";

describe("[CSR] elmethisBlockRegistry", () => {
  it.each([NotionPage, TablesAndTabs, CodeAndMath, MediaAndEmbeds])(
    "accepts Storybook spec %#",
    (story) => {
      expect(elmethisBlockCatalog.validate(story.args.spec)).toMatchObject({
        success: true,
      });
    },
  );

  it("covers the catalog and renders inline runs and nested list items", () => {
    expect(Object.keys(registry)).toEqual(elmethisBlockCatalog.componentNames);
    const spec: Spec = {
      root: "list",
      elements: {
        list: { type: "List", props: { style: "ordered" }, children: ["item"] },
        item: { type: "ListItem", props: {}, children: ["intro"] },
        intro: { type: "Paragraph", props: {}, children: ["text", "link"] },
        text: {
          type: "RichText",
          props: { text: "Read ", decoration: ["bold", "italic"] },
        },
        link: {
          type: "LinkText",
          props: { text: "notes", href: { $state: "/url" } },
        },
      },
    };
    const store = createStateStore({ url: "/notes" });
    const { container } = render(() => (
      <Renderer registry={registry} spec={spec} store={store} />
    ));
    const run = container.querySelector("ol > li > p strong em");
    expect(run).toHaveTextContent("Read");
    expect(container.querySelector("a")).toHaveAttribute("href", "/notes");
    store.set("/url", "javascript:alert(1)");
    flush();
    expect(container.querySelector("a")).toBeNull();
    expect(container.querySelector("em")).toBe(run);
  });

  it("recovers when a partial equation becomes valid", () => {
    const store = createStateStore({ expression: "x^{" });
    const spec: Spec = {
      root: "formula",
      elements: {
        formula: {
          type: "Katex",
          props: { expression: { $state: "/expression" } },
        },
      },
    };
    const view = render(() => (
      <Renderer registry={registry} spec={spec} store={store} />
    ));
    expect(view.container.querySelector("code")).toHaveTextContent("x^{");
    store.set("/expression", "x^{2}");
    flush();
    expect(view.container.querySelector("math msup")).not.toBeNull();
  });

  it("writes toggle and repeated task bindings and dispatches change actions", () => {
    const store = createStateStore({
      open: false,
      tasks: [{ name: "Review", done: false }],
    });
    const spec: Spec = {
      root: "toggle",
      elements: {
        toggle: {
          type: "Toggle",
          props: { open: { $bindState: "/open" } },
          slots: { summary: ["summary"] },
          children: ["tasks"],
        },
        summary: {
          type: "RichText",
          props: { text: "Tasks", decoration: ["bold"] },
        },
        tasks: {
          type: "Column",
          props: {},
          repeat: { statePath: "/tasks", key: "name" },
          children: ["task"],
        },
        task: {
          type: "ToDo",
          props: { label: { $item: "name" }, checked: { $bindItem: "done" } },
          on: {
            change: {
              action: "setState",
              params: { statePath: "/edited", value: true },
            },
          },
        },
      },
    };
    const view = render(() => (
      <Renderer registry={registry} spec={spec} store={store} />
    ));
    fireEvent.click(view.getByText("Tasks"));
    flush();
    expect(store.get("/open")).toBe(true);
    fireEvent.click(view.getByText("Review"));
    flush();
    expect(store.get("/tasks/0/done")).toBe(true);
    expect(store.get("/edited")).toBe(true);
  });
});
