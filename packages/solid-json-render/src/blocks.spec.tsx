import { elmethisBlockCatalog, type Spec } from "@elmethis/json-render";
import { compileSpecStream, createStateStore } from "@json-render/core";
import { fireEvent, render } from "@solidjs/testing-library";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import { elmethisBlockRegistry as registry } from "./blocks";
import {
  CodeAndMath,
  MediaAndEmbeds,
  NotionPage,
  TablesAndTabs,
} from "./blocks.stories";
import fieldNotes from "./field-notes.jsonl?raw";
import { Renderer } from "./index";
import { StreamingDocument } from "./streaming-document";

describe("[CSR] elmethisBlockRegistry", () => {
  it.each([NotionPage, TablesAndTabs, CodeAndMath, MediaAndEmbeds])(
    "accepts Storybook spec %#",
    (story) => {
      expect(elmethisBlockCatalog.validate(story.args.spec)).toMatchObject({
        success: true,
      });
    },
  );

  it("pauses, steps and replays the field notes without losing edits midstream", async () => {
    expect(
      elmethisBlockCatalog.validate(compileSpecStream(fieldNotes)).success,
    ).toBe(true);
    vi.useFakeTimers();
    try {
      const view = render(() => <StreamingDocument />);
      const click = (name: string) => {
        fireEvent.click(view.getByRole("button", { name }));
        flush();
      };
      await vi.advanceTimersByTimeAsync(3000);
      click("Pause");
      const task = view.getByText("Pack the sample kit");
      fireEvent.click(task);
      flush();
      await vi.advanceTimersByTimeAsync(5000);
      expect(view.container.querySelector("p")).toBeNull();
      click("Step");
      expect(view.container.querySelector("p")).toHaveTextContent(
        "The tide is receding.",
      );
      click("Resume");
      await vi.advanceTimersByTimeAsync(10000);
      expect(view.getByText("Pack the sample kit")).toBe(task);
      expect(view.getByText("Kit ready for the next survey.")).toBeTruthy();
      expect(view.getAllByRole("listitem")).toHaveLength(3);
      expect(view.getByText("Upper basin · 18.1 °C")).toBeTruthy();
      expect(view.getByRole("button", { name: "Step" })).toBeDisabled();
      expect(vi.getTimerCount()).toBe(0);
      click("Replay");
      expect(view.queryByRole("listitem")).toBeNull();
      await vi.advanceTimersByTimeAsync(3000);
      expect(view.getByText("Pack the sample kit")).toBeTruthy();
      expect(view.queryByText("Kit ready for the next survey.")).toBeNull();
      view.unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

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

  it("promotes only the first visible cell across repeated columns", () => {
    const store = createStateStore({
      cells: [
        { id: "a", shown: false },
        { id: "b", shown: true },
        { id: "c", shown: true },
      ],
    });
    const spec: Spec = {
      root: "table",
      elements: {
        table: {
          type: "Table",
          props: { hasColumnHeader: true },
          children: ["row"],
        },
        row: {
          type: "TableRow",
          props: {},
          repeat: { statePath: "/cells", key: "id" },
          children: ["cell"],
        },
        cell: {
          type: "TableCell",
          props: { text: { $item: "id" } },
          visible: { $item: "shown" },
        },
      },
    };
    const { container } = render(() => (
      <Renderer registry={registry} spec={spec} store={store} />
    ));
    expect(container.querySelectorAll('th[scope="row"]')).toHaveLength(1);
    expect(container.querySelector("th")).toHaveTextContent("b");
    expect(container.querySelector("td")).toHaveTextContent("c");
    store.set("/cells/0/shown", true);
    flush();
    expect(container.querySelector("th")).toHaveTextContent("a");
    expect(container.querySelectorAll("td")).toHaveLength(2);
  });

  it("reindexes visible cells when a leading binding becomes valid", () => {
    const store = createStateStore({ text: 42 });
    const spec: Spec = {
      root: "table",
      elements: {
        table: {
          type: "Table",
          props: { hasColumnHeader: true },
          children: ["row"],
        },
        row: { type: "TableRow", props: {}, children: ["first", "second"] },
        first: { type: "TableCell", props: { text: { $state: "/text" } } },
        second: { type: "TableCell", props: { text: "Second" } },
      },
    };
    const { container } = render(() => (
      <Renderer registry={registry} spec={spec} store={store} />
    ));
    expect(container.querySelector('th[scope="row"]')).toHaveTextContent(
      "Second",
    );
    store.set("/text", "First");
    flush();
    expect(container.querySelector('th[scope="row"]')).toHaveTextContent(
      "First",
    );
    expect(container.querySelector("td")).toHaveTextContent("Second");
  });

  it("promotes the next cell when a leading table cell is hidden", () => {
    const spec: Spec = {
      root: "table",
      elements: {
        table: {
          type: "Table",
          props: { hasColumnHeader: true },
          children: ["row"],
        },
        row: { type: "TableRow", props: {}, children: ["hidden", "label"] },
        hidden: {
          type: "TableCell",
          props: { text: "Hidden" },
          visible: false,
        },
        label: { type: "TableCell", props: { text: "Label" } },
      },
    };
    const { container } = render(() => (
      <Renderer registry={registry} spec={spec} />
    ));
    expect(container.querySelector('th[scope="row"]')).toHaveTextContent(
      "Label",
    );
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
