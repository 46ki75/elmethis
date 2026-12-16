import { createStateStore } from "@json-render/core";
import { render } from "@solidjs/testing-library";
import { expect, it } from "vitest";
import { page } from "vitest/browser";

import { elmethisBlockRegistry } from "./blocks";
import { MediaAndEmbeds, TablesAndTabs } from "./blocks.stories";
import { Renderer } from "./index";

it("switches the bound tab without rebuilding the repeated table", async () => {
  const spec = TablesAndTabs.args.spec;
  const store = createStateStore(spec.state);
  const view = render(() => (
    <Renderer registry={elmethisBlockRegistry} store={store} spec={spec} />
  ));
  const screen = page.elementLocator(view.baseElement);
  const table = screen.getByRole("table").element();
  expect(table.querySelectorAll("thead tr")).toHaveLength(1);
  expect(table.querySelectorAll('tbody th[scope="row"]')).toHaveLength(3);
  await screen.getByText("Observations").click();
  expect(store.get("/tab")).toBe("notes");
  await screen.getByText("Readings").click();
  expect(store.get("/tab")).toBe("readings");
  expect(screen.getByRole("table").element()).toBe(table);
});

it("embeds HTML without granting scripts or same-origin privileges", () => {
  const view = render(() => (
    <Renderer
      registry={elmethisBlockRegistry}
      spec={MediaAndEmbeds.args.spec}
    />
  ));
  const frame = view.container.querySelector("iframe");
  expect(frame).toHaveAttribute("sandbox", "");
  expect(frame?.srcdoc).toContain("Low tide");
});
