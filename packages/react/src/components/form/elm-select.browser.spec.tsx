import "@elmethis/core/tokens.css";
import { useState } from "react";
import { render } from "vitest-browser-react";
import { describe, expect, test, vi } from "vitest";

import { ElmSelect, type ElmSelectOption } from "./elm-select";

// ElmSelect renders its options with a per-iteration inline `onClick` inside
// `options.map(...)`, and the collapsed list is clipped (not `display:none`) by
// ElmCollapse's `grid-template-rows: 0fr` + `overflow: hidden`. Real layout/
// focus and a genuine option click are exercised here in a real browser.

const OPTIONS: ElmSelectOption[] = [
  { id: "a", Content: () => "Apple" },
  { id: "b", Content: () => <strong>Banana</strong> },
  { id: "c", Content: () => "Cherry" },
];

const Harness = () => {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div>
      <output data-testid="selected">{String(selected)}</output>
      <ElmSelect
        label="Pick"
        selectedOptionId={selected}
        onSelectedOptionIdChange={setSelected}
        options={OPTIONS}
      />
    </div>
  );
};

// The options are clipped, not removed, so they still report "visible". Detect
// open/closed via the state class. CSS Modules keep the authored name as a
// substring.
const selectRoot = () =>
  document.querySelector('[class*="elm-select"]') as HTMLElement;
const isActive = () => /_active_/.test(selectRoot().className);
const selectedText = () =>
  document.querySelector('[class*="selected-option"]')?.textContent ?? "";

describe("[CSR] ElmSelect option selection", () => {
  test("clicking an option resolves its handler and updates the binding", async () => {
    const screen = await render(<Harness />);

    // Open the dropdown (the select root toggles `isOpen` on click).
    await screen.getByText("Pick").click();

    // Click an option — if the per-iteration handler failed, the binding would
    // never change.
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
    const screen = await render(<Harness />);

    await screen.getByText("Pick").click();
    await vi.waitFor(() => expect(isActive()).toBe(true));

    await screen.getByText("Cherry").click();

    await vi.waitFor(() =>
      expect(screen.getByTestId("selected").element().textContent).toBe("c"),
    );
    // The option handler sets `isOpen = false`, so the select drops its active
    // (open) state class.
    await vi.waitFor(() => expect(isActive()).toBe(false));
  });

  test("hides the select frame without changing dropdown behavior", async () => {
    const screen = await render(
      <ElmSelect
        label="Pick"
        options={OPTIONS}
        frameless
        style={{ transition: "none" }}
      />,
    );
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
