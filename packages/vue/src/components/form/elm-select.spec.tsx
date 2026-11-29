import { describe, it, expect } from "vitest";
import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";

import { ElmSelect, type ElmSelectOption } from "./elm-select";

const BananaOption = defineComponent({
  setup: () => () => h("strong", "Banana"),
});
const OPTIONS: ElmSelectOption[] = [
  { id: "a", Content: () => "Apple" },
  { id: "b", Content: BananaOption },
];

describe("[SSR] ElmSelect", () => {
  it("renders the label and placeholder when nothing is selected", async () => {
    const html = await renderToString(
      createSSRApp({
        render: () =>
          h(ElmSelect, {
            label: "Pick a model",
            placeholder: "Choose one",
            options: OPTIONS,
          }),
      }),
    );
    expect(html).toContain("Pick a model");
    expect(html).toContain("Choose one");
  });

  it("renders selected option content in both the preview and menu", async () => {
    const html = await renderToString(
      createSSRApp({
        render: () =>
          h(ElmSelect, {
            label: "Pick",
            selectedOptionId: "b",
            options: OPTIONS,
          }),
      }),
    );
    expect(html.match(/<strong>Banana<\/strong>/g)).toHaveLength(2);
  });
});
