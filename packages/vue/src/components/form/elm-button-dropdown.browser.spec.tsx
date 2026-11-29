import { render } from "vitest-browser-vue";
import { defineComponent, h, ref } from "vue";
import { describe, expect, test } from "vitest";

import { ElmButtonDropdown } from "./elm-button-dropdown";

// ElmButtonDropdown renders its menu items with per-iteration `onClick`
// handlers, and the collapsed list is clipped (not `display:none`) by
// ElmCollapse's `grid-template-rows: 0fr` + `overflow: hidden`. Real layout and
// a genuine caret-open + item click are exercised here in a real browser.

const RemoveItem = () => h("strong", "Remove");

const Harness = defineComponent({
  name: "Harness",
  setup() {
    const selected = ref<string | null>(null);
    return () =>
      h("div", [
        h("output", { "data-testid": "selected" }, String(selected.value)),
        h(ElmButtonDropdown, {
          label: "Run",
          selectedOptionId: selected.value,
          "onUpdate:selectedOptionId": (v: string | null) =>
            (selected.value = v),
          items: [
            { id: "edit", Content: () => "Edit" },
            { id: "remove", Content: RemoveItem },
          ],
        }),
      ]);
  },
});

describe("[browser] ElmButtonDropdown selection", () => {
  test("the caret opens the menu and an item click updates the binding + display", async () => {
    const screen = await render(Harness);

    await screen.getByRole("button", { name: "Toggle dropdown" }).click();
    const row = screen.getByText("Remove");
    const rowContent = row.element();
    await row.click();

    await expect
      .element(screen.getByTestId("selected"))
      .toHaveTextContent("remove");
    const main = screen.getByRole("button", { name: "Remove" });
    await expect.element(main).toBeInTheDocument();
    const mainContent = main.element().querySelector("strong");
    expect(mainContent).toHaveTextContent("Remove");
    expect(mainContent).not.toBe(rowContent);
    expect(rowContent).toBeInTheDocument();
  });
});
