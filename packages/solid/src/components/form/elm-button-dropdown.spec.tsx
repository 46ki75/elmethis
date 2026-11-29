import { fireEvent, render } from "@solidjs/testing-library";
import { createSignal, flush } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ElmButtonDropdown,
  type ElmButtonDropdownItem,
} from "./elm-button-dropdown";
import styles from "./elm-button-dropdown.module.css";

const ITEMS: ElmButtonDropdownItem[] = [
  { id: "edit", Content: () => "Edit" },
  { id: "remove", Content: () => "Remove" },
];

describe("[CSR] ElmButtonDropdown", () => {
  afterEach(() => vi.restoreAllMocks());

  it("forwards native root props and a ref without leaking semantic props", () => {
    let root: HTMLDivElement | undefined;
    const rendered = render(() => (
      <ElmButtonDropdown
        ref={(element) => {
          root = element;
        }}
        label="Run"
        items={ITEMS}
        class="custom-dropdown"
        style={{ width: "14rem" }}
        data-testid="dropdown"
        aria-label="Model actions"
        block
      />
    ));
    const dropdown = rendered.getByTestId("dropdown");

    expect(dropdown).toBe(root);
    expect(dropdown).toHaveClass("custom-dropdown", styles.block);
    expect(dropdown.style.width).toBe("14rem");
    expect(dropdown).toHaveAttribute("aria-label", "Model actions");
    expect(dropdown).not.toHaveAttribute("items");
    expect(dropdown).not.toHaveAttribute("block");
  });

  it("preserves selection, item, aggregate, and auto-close callback order", () => {
    const order: string[] = [];
    const items: ElmButtonDropdownItem[] = [
      {
        id: "edit",
        Content: () => "Edit",
        onClick: () => order.push("item"),
      },
    ];
    const rendered = render(() => (
      <ElmButtonDropdown
        label="Run"
        items={items}
        onSelectedOptionIdChange={(id) => order.push(`selected:${id}`)}
        onItemClick={() => order.push("aggregate")}
        onOpenChange={(open) => order.push(`open:${open}`)}
      />
    ));
    const caret = rendered.getByRole("button", { name: "Toggle dropdown" });

    fireEvent.click(caret);
    flush();
    expect(order).toEqual(["open:true"]);
    order.length = 0;
    fireEvent.click(rendered.getByText("Edit"));
    flush();

    expect(order).toEqual(["selected:edit", "item", "aggregate", "open:false"]);
    expect(caret).toHaveAttribute("aria-expanded", "false");
    expect(rendered.getByRole("button", { name: "Edit" })).toBeInTheDocument();
  });

  it("renders separate instances of item content in the menu and main button", () => {
    const EditItem = () => <strong>Edit</strong>;
    const rendered = render(() => (
      <ElmButtonDropdown
        label="Run"
        items={[{ id: "edit", Content: EditItem }]}
      />
    ));

    fireEvent.click(rendered.getByRole("button", { name: "Toggle dropdown" }));
    flush();
    const menuContent = rendered.getByText("Edit", { selector: "strong" });
    fireEvent.click(menuContent);
    flush();

    const buttonContent = rendered
      .getByRole("button", { name: "Edit" })
      .querySelector("strong");
    expect(buttonContent).toHaveTextContent("Edit");
    expect(buttonContent).not.toBe(menuContent);
    expect(menuContent.closest(`.${styles.item}`)).toBeInTheDocument();
  });

  it("treats null as controlled and reports the selected item to the main action", () => {
    const [selected, setSelected] = createSignal<string | null>(null);
    const onClick = vi.fn();
    const rendered = render(() => (
      <ElmButtonDropdown
        label="Run"
        items={ITEMS}
        selectedOptionId={selected()}
        defaultSelectedOptionId="edit"
        onSelectedOptionIdChange={setSelected}
        onClick={onClick}
      />
    ));

    fireEvent.click(rendered.getByRole("button", { name: "Run" }));
    flush();
    expect(onClick).toHaveBeenLastCalledWith(null);

    fireEvent.click(rendered.getByRole("button", { name: "Toggle dropdown" }));
    flush();
    fireEvent.click(rendered.getByText("Remove"));
    flush();
    fireEvent.click(rendered.getByRole("button", { name: "Remove" }));
    flush();
    expect(onClick).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: "remove" }),
    );

    setSelected(null);
    flush();
    expect(rendered.getByRole("button", { name: "Run" })).toBeInTheDocument();
  });

  it("keeps the menu open when autoClose is false and closes outside", () => {
    const onOpenChange = vi.fn();
    const rendered = render(() => (
      <div>
        <button data-testid="outside">Outside</button>
        <ElmButtonDropdown
          label="Run"
          items={ITEMS}
          autoClose={false}
          onOpenChange={onOpenChange}
        />
      </div>
    ));
    const caret = rendered.getByRole("button", { name: "Toggle dropdown" });

    fireEvent.click(caret);
    flush();
    fireEvent.click(rendered.getByText("Edit"));
    flush();
    expect(caret).toHaveAttribute("aria-expanded", "true");
    expect(onOpenChange).toHaveBeenCalledTimes(1);

    fireEvent.click(rendered.getByTestId("outside"));
    flush();
    expect(caret).toHaveAttribute("aria-expanded", "false");
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
  });

  it("can close from an outside click dispatched during the open callback", () => {
    const onOpenChange = vi.fn((open: boolean) => {
      if (open) {
        fireEvent.click(rendered.getByTestId("outside"));
      }
    });
    const rendered = render(() => (
      <div>
        <button data-testid="outside">Outside</button>
        <ElmButtonDropdown
          label="Run"
          items={ITEMS}
          onOpenChange={onOpenChange}
        />
      </div>
    ));
    const caret = rendered.getByRole("button", { name: "Toggle dropdown" });

    fireEvent.click(caret);
    flush();

    expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
    expect(caret).toHaveAttribute("aria-expanded", "false");
  });

  it("ignores disabled items and independently disables both segments", () => {
    const onItemClick = vi.fn();
    const rendered = render(() => (
      <ElmButtonDropdown
        label="Run"
        items={[{ id: "remove", Content: () => "Remove", disabled: true }]}
        disableMainButton
        onItemClick={onItemClick}
      />
    ));
    const buttons = rendered.getAllByRole("button");

    expect(buttons[0]).toBeDisabled();
    expect(buttons[1]).not.toBeDisabled();
    fireEvent.click(rendered.getByText("Remove"));
    flush();
    expect(onItemClick).not.toHaveBeenCalled();
  });

  it("removes the outside-click listener on cleanup", () => {
    const removeEventListener = vi.spyOn(document, "removeEventListener");
    const rendered = render(() => (
      <ElmButtonDropdown label="Run" items={ITEMS} />
    ));

    rendered.unmount();
    expect(removeEventListener).toHaveBeenCalledWith(
      "click",
      expect.any(Function),
    );
  });
});
