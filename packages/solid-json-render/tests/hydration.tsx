import { Renderer, type ComponentRegistry } from "@elmethis/solid-json-render";
import { elmethisBlockRegistry } from "@elmethis/solid-json-render/blocks";
import { createStateStore, type Spec } from "@json-render/core";
import { generateHydrationScript, hydrate, renderToString } from "@solidjs/web";

const spec: Spec = {
  root: "page",
  state: { label: "Start", done: false },
  elements: {
    page: {
      type: "Column",
      props: {},
      children: ["title", "button", "task", "message"],
    },
    title: { type: "Heading", props: { level: 2, text: "Checklist" } },
    task: {
      type: "ToDo",
      props: { label: "Review", checked: { $bindState: "/done" } },
    },
    message: {
      type: "Paragraph",
      props: { text: "Reviewed" },
      visible: { $state: "/done" },
    },
    button: {
      type: "Button",
      props: { label: { $state: "/label" } },
      on: { press: { action: "start" } },
    },
  },
};
const registry: ComponentRegistry = {
  ...elmethisBlockRegistry,
  Button: (ctx) => (
    <button onClick={() => ctx.emit("press")}>{String(ctx.props.label)}</button>
  ),
};

let clicks = 0;
const App = () => {
  const store = {
    ...createStateStore({ label: "Ready", done: false }),
    getServerSnapshot: () => spec.state!,
  };
  return (
    <Renderer
      spec={spec}
      store={store}
      registry={registry}
      handlers={{
        start: (_, state) => state.set("/label", `Started ${++clicks}`),
      }}
    />
  );
};

export function html() {
  const app = renderToString(App);
  return `<!doctype html><html><head><link rel="icon" href="data:,">${generateHydrationScript()}</head><body><div id="app">${app}</div></body></html>`;
}

export function resume() {
  return hydrate(App, document.getElementById("app")!);
}
