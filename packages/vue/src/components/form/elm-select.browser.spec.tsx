import "@elmethis/core/tokens.css";
import { render } from "vitest-browser-vue";
import { defineComponent, h, reactive, ref } from "vue";
import { describe, expect, test, vi } from "vitest";

import { ElmSelect, type ElmSelectOption } from "./elm-select";

// ElmSelect renders its options with per-iteration `onClick` handlers, and the
// collapsed list is clipped (not `display:none`) by ElmCollapse's
// `grid-template-rows: 0fr` + `overflow: hidden`. Real layout and a genuine
// option click are exercised here in a real browser.

const BananaOption = defineComponent({
  setup: () => () => h("strong", "Banana"),
});
const OPTIONS: ElmSelectOption[] = [
  { id: "a", Content: () => "Apple" },
  { id: "b", Content: BananaOption },
  { id: "c", Content: () => "Cherry" },
];

const Harness = defineComponent({
  name: "Harness",
  setup() {
    const selected = ref<string | null>(null);
    const options = reactive(OPTIONS);
    return () =>
      h("div", [
        h("output", { "data-testid": "selected" }, String(selected.value)),
        h(ElmSelect, {
          label: "Pick",
          selectedOptionId: selected.value,
          "onUpdate:selectedOptionId": (v: string | null) =>
            (selected.value = v),
          options,
        }),
      ]);
  },
});

const selectRoot = () =>
  document.querySelector('[class*="elm-select"]') as HTMLElement;
const isActive = () => /active/.test(selectRoot().className);
const selectedText = () =>
  document.querySelector('[class*="selected-option"]')?.textContent ?? "";

describe("[browser] ElmSelect option selection", () => {
  test("clicking an option resolves its handler and updates the binding", async () => {
    const screen = await render(Harness);

    await screen.getByText("Pick").click();
    const row = screen.getByText("Banana");
    const rowContent = row.element();
    await row.click();

    await expect.element(screen.getByTestId("selected")).toHaveTextContent("b");
    const previewContent = selectRoot().querySelector(
      '[class*="selected-option"] strong',
    );
    expect(previewContent).toHaveTextContent("Banana");
    expect(previewContent).not.toBe(rowContent);
    expect(rowContent).toBeInTheDocument();
  });

  test("selecting an option closes the dropdown", async () => {
    const screen = await render(Harness);

    await screen.getByText("Pick").click();
    await vi.waitFor(() => expect(isActive()).toBe(true));

    await screen.getByText("Cherry").click();

    await vi.waitFor(() =>
      expect(screen.getByTestId("selected").element().textContent).toBe("c"),
    );
    await vi.waitFor(() => expect(isActive()).toBe(false));
  });

  test("hides the select frame without changing dropdown behavior", async () => {
    const screen = await render(ElmSelect, {
      props: {
        label: "Pick",
        options: OPTIONS,
        frameless: true,
        style: { transition: "none" },
      },
    });
    const select = selectRoot();
    const style = getComputedStyle(select);

    expect(style.backgroundColor).toBe("rgba(0, 0, 0, 0)");
    expect(style.boxShadow).toBe("none");
    expect(select.hasAttribute("frameless")).toBe(false);

    await screen.getByText("Select an option").click();
    await expect.poll(isActive).toBe(true);
    expect(style.borderTopColor).toBe("rgba(0, 0, 0, 0)");

    await screen.getByText("Apple").click();
    await expect.poll(isActive).toBe(false);
    expect(selectedText()).toBe("Apple");
  });
});
