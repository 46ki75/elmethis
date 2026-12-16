import { ElmButton, ElmInlineText, ElmProgress } from "@elmethis/solid";
import { createSpecStreamCompiler, type Spec } from "@json-render/core";
import { createEffect, createSignal } from "solid-js";

import { elmethisBlockRegistry } from "./blocks";
import fieldNotes from "./field-notes.jsonl?raw";
import { Renderer } from "./index";

const lines = fieldNotes.trim().split("\n");

export function StreamingDocument() {
  const stream = createSpecStreamCompiler<Spec>({ root: "", elements: {} });
  const [spec, setSpec] = createSignal(stream.getResult());
  const [count, setCount] = createSignal(0);
  const [paused, setPaused] = createSignal(false);
  const done = () => count() === lines.length;

  function step() {
    if (done()) {
      return;
    }
    const { result } = stream.push(`${lines[count()]}\n`);
    setSpec(result);
    setCount((n) => n + 1);
  }

  function replay() {
    stream.reset({ root: "", elements: {} });
    setSpec(stream.getResult());
    setCount(0);
    setPaused(false);
  }

  createEffect(
    () => !paused() && !done(),
    (playing) => {
      if (!playing) {
        return undefined;
      }
      const timer = setInterval(step, 500);
      return () => clearInterval(timer);
    },
  );

  return (
    <div
      style={{
        "max-width": "46rem",
        margin: "1rem auto",
        "line-height": "1.6",
      }}
    >
      <div style={{ display: "grid", gap: "0.75rem", "margin-bottom": "2rem" }}>
        <div
          style={{
            display: "flex",
            "align-items": "center",
            "flex-wrap": "wrap",
            gap: "0.5rem",
          }}
        >
          <ElmButton
            type="button"
            primary
            disabled={done()}
            onClick={() => setPaused((value) => !value)}
          >
            {paused() && !done() ? "Resume" : "Pause"}
          </ElmButton>
          <ElmButton
            type="button"
            disabled={!paused() || done()}
            onClick={step}
          >
            Step
          </ElmButton>
          <ElmButton type="button" onClick={replay}>
            Replay
          </ElmButton>
          <ElmInlineText style={{ "margin-left": "auto" }}>
            {done() ? "Complete" : paused() ? "Paused" : "Streaming"} ·{" "}
            {`${count()} / ${lines.length} patches`}
          </ElmInlineText>
        </div>
        <ElmProgress
          aria-label="JSONL patches received"
          max={lines.length}
          value={count()}
          color="var(--elmethis-color-primary)"
          transition
        />
        <details>
          <summary style={{ cursor: "pointer" }}>
            <ElmInlineText>Latest JSONL patch</ElmInlineText>
          </summary>
          <pre
            style={{ "white-space": "pre-wrap", "overflow-wrap": "anywhere" }}
          >
            {lines[count() - 1] ?? "Waiting for the first patch…"}
          </pre>
        </details>
      </div>
      <article aria-busy={done() ? "false" : "true"}>
        <Renderer
          spec={spec()}
          registry={elmethisBlockRegistry}
          loading={!done()}
        />
      </article>
    </div>
  );
}
