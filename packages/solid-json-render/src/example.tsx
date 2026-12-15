import { defineCatalog, schema, type Spec } from "@elmethis/json-render";
import { z } from "zod";

import { defineRegistry } from "./index";

export const catalog = defineCatalog(schema, {
  components: {
    Card: {
      props: z.object({ title: z.string() }),
      slots: ["default", "footer"],
    },
    Text: { props: z.object({ text: z.union([z.string(), z.number()]) }) },
    Field: { props: z.object({ label: z.string(), value: z.string() }) },
    Button: { props: z.object({ label: z.string() }), events: ["press"] },
  },
  actions: { increment: { params: z.object({ by: z.number() }) } },
});

export const example = defineRegistry(catalog, {
  components: {
    Card: (ctx) => (
      <section
        style={{
          display: "grid",
          gap: "0.75rem",
          padding: "1rem",
          border: "1px solid #8886",
          "border-radius": "0.75rem",
        }}
      >
        <strong>{ctx.props.title}</strong>
        {ctx.children}
        {ctx.slot("footer")}
      </section>
    ),
    Text: (ctx) => <output>{String(ctx.props.text)}</output>,
    Field: (ctx) => (
      <label>
        {ctx.props.label}{" "}
        <input
          value={ctx.props.value}
          onInput={(event) => ctx.setBound("value", event.currentTarget.value)}
        />
      </label>
    ),
    Button: (ctx) => (
      <button type="button" onClick={(event) => ctx.emit("press", event)}>
        {ctx.props.label}
      </button>
    ),
  },
  actions: {
    increment: (params, store) =>
      store.set("/count", Number(store.get("/count")) + params.by),
  },
});

export const counter: Spec = {
  root: "card",
  state: { count: 0 },
  elements: {
    card: {
      type: "Card",
      props: { title: "Counter" },
      children: ["value", "add", "reset"],
    },
    value: {
      type: "Text",
      props: { text: { $state: "/count" } },
      children: [],
    },
    add: {
      type: "Button",
      props: { label: "Increment" },
      children: [],
      on: { press: { action: "increment", params: { by: 1 } } },
    },
    reset: {
      type: "Button",
      props: { label: "Reset" },
      children: [],
      visible: { $state: "/count", gt: 0 },
      on: {
        press: {
          action: "setState",
          params: { statePath: "/count", value: 0 },
        },
      },
    },
  },
};

export const people: Spec = {
  root: "list",
  state: {
    people: [
      { id: "a", name: "Ada" },
      { id: "b", name: "Grace" },
    ],
  },
  elements: {
    list: {
      type: "Card",
      props: { title: "Team" },
      children: ["field", "greeting"],
      repeat: { statePath: "/people", key: "id" },
    },
    field: {
      type: "Field",
      props: { label: "Name", value: { $bindItem: "name" } },
      children: [],
    },
    greeting: {
      type: "Text",
      props: { text: { $template: "Hello, ${name}!" } },
      children: [],
    },
  },
};
