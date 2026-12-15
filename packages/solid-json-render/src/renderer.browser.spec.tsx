import { createSpecStreamCompiler, type Spec } from "@json-render/core";
import { render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { page } from "vitest/browser";
import { expect, it } from "vitest";

import { example } from "./example";
import { Renderer } from "./index";

it("keeps a focused input and its edits as missing siblings arrive", async () => {
  const stream = createSpecStreamCompiler<Spec>({
    root: "panel",
    state: { name: "" },
    elements: {
      panel: {
        type: "Card",
        props: { title: "Profile" },
        children: ["edit", "label"],
      },
      edit: {
        type: "Field",
        props: { label: "Name", value: { $bindState: "/name" } },
      },
    },
  });
  const [spec, setSpec] = createSignal(stream.getResult());
  const view = render(() => <Renderer {...example} spec={spec()} loading />);
  const screen = page.elementLocator(view.baseElement);
  const field = screen.getByRole("textbox", { name: "Name" });
  const original = field.element();
  await field.fill("Ada");
  const line = JSON.stringify({
    op: "add",
    path: "/elements/label",
    value: { type: "Text", props: { text: { $state: "/name" } } },
  });
  setSpec(stream.push(`${line}\n`).result);
  await expect.element(screen.getByText("Ada")).toBeVisible();
  expect(field.element()).toBe(original);
  await expect.element(field).toHaveFocus();
  setSpec(
    stream.push(
      '{"op":"replace","path":"/elements/label/props/text","value":"Ready"}\n',
    ).result,
  );
  await expect.element(screen.getByText("Ready")).toBeVisible();
  await expect.element(field).toHaveValue("Ada");
});
