import { createStateStore } from "@json-render/core";
import { renderToStream, renderToString } from "@solidjs/web";
import { createMemo, Loading } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import { counter, example, people } from "./example";
import { Renderer } from "./index";

describe("[SSR] Renderer", () => {
  it("renders the initial state without browser APIs or leaking between requests", () => {
    const render = (count: number) =>
      renderToString(() => (
        <Renderer {...example} spec={counter} state={{ count }} />
      ));
    expect(render(2)).toContain("Reset");
    const fresh = render(0);
    expect(fresh).toContain("Increment");
    expect(fresh).not.toContain("Reset");
  });

  it("uses the external server snapshot without subscribing on the server", () => {
    const store = {
      ...createStateStore({ count: 20 }),
      getServerSnapshot: () => ({ count: 0 }),
    };
    const subscribe = vi.spyOn(store, "subscribe");
    const html = renderToString(() => (
      <Renderer {...example} spec={counter} store={store} />
    ));
    expect(html).toContain("Increment");
    expect(html).not.toContain("Reset");
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("flushes a loading shell before a registered async component resolves", async () => {
    let resolve!: (value: string) => void;
    const pending = new Promise<string>((done) => {
      resolve = done;
    });
    const stream = renderToStream(() => (
      <Renderer
        spec={{
          root: "async",
          elements: { async: { type: "Async", props: {} } },
        }}
        registry={{
          Async: () => {
            const text = createMemo(() => pending);
            return (
              <Loading fallback={<i>Waiting</i>}>
                <strong>{text()}</strong>
              </Loading>
            );
          },
        }}
      />
    ));
    const reader = stream.readable.getReader();
    const decoder = new TextDecoder();
    const shell = decoder.decode((await reader.read()).value);
    expect(shell).toContain("Waiting");
    expect(shell).not.toContain("Loaded");
    resolve("Loaded");
    let remaining = "";
    for (
      let chunk = await reader.read();
      !chunk.done;
      chunk = await reader.read()
    ) {
      remaining += decoder.decode(chunk.value, { stream: true });
    }
    expect(remaining).toContain("Loaded");
  });

  it("streams nested, escaped output", async () => {
    const html = await renderToStream(() => (
      <Renderer
        {...example}
        spec={people}
        state={{ people: [{ id: "a", name: "<script>" }] }}
      />
    ));
    expect(html).toContain("Hello, &lt;script");
    expect(html).not.toContain("Hello, <script>");
  });
});
