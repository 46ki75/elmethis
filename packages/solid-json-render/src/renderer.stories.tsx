import { createSpecStreamCompiler, type Spec } from "@json-render/core";
import { createSignal, For } from "solid-js";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { counter, example, people } from "./example";
import { Renderer } from "./index";

function Example(props: { spec: Spec }) {
  return <Renderer {...example} spec={props.spec} />;
}

const meta = {
  title: "JSON Render/Renderer",
  component: Example,
  tags: ["autodocs"],
  args: { spec: counter },
  parameters: { layout: "centered" },
} satisfies Meta<typeof Example>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Counter: Story = {};
export const EditableRows: Story = { args: { spec: people } };

// Drive the same JSONL compiler a network stream would, one record at a time.
function StreamDemo() {
  const stream = createSpecStreamCompiler<Spec>({
    root: counter.root,
    elements: {},
    state: counter.state,
  });
  const [spec, setSpec] = createSignal(stream.getResult());
  const steps = Object.entries(counter.elements);
  return (
    <div style={{ display: "grid", gap: "1rem" }}>
      <div>Send a component to the renderer:</div>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <For each={steps}>
          {([key, value]) => (
            <button
              type="button"
              onClick={() => {
                const line = JSON.stringify({
                  op: "add",
                  path: `/elements/${key}`,
                  value,
                });
                setSpec(stream.push(`${line}\n`).result);
              }}
            >
              {key}
            </button>
          )}
        </For>
      </div>
      <Renderer {...example} spec={spec()} loading />
      <pre>{JSON.stringify(spec(), null, 2)}</pre>
    </div>
  );
}

export const Streaming: Story = { render: () => <StreamDemo /> };
