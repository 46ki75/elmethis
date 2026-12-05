import { fireEvent, render } from "@solidjs/testing-library";
import { flush, createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ElmColorPrimitiveSample } from "./elm-color-primitive-sample";

const mockClipboard = () => {
  const writeText = vi
    .fn<(text: string) => Promise<void>>()
    .mockResolvedValue();
  Object.defineProperty(window.navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
  return writeText;
};

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(window.navigator, "clipboard");
});

describe("[CSR] ElmColorPrimitiveSample", () => {
  it("renders every primitive color step and the default copy mode", () => {
    const rendered = render(() => <ElmColorPrimitiveSample />);

    for (const hue of [
      "red",
      "orange",
      "yellow",
      "lime",
      "green",
      "cyan",
      "blue",
      "purple",
      "magenta",
    ]) {
      for (const step of [200, 300, 400, 600, 700, 800]) {
        expect(
          rendered.container.querySelector(
            `[data-copy-token="--elmethis-primitive-color-${hue}-base-${step}"]`,
          ),
        ).toBeInTheDocument();
      }
    }
    expect(
      rendered.container.querySelector(
        '[data-copy-token="--elmethis-primitive-color-slate-700"]',
      ),
    ).toBeInTheDocument();
    expect(rendered.getByRole("button")).toHaveTextContent(
      "Copy: variable name",
    );
  });

  it.each(["muted", "vivid"])(
    "renders %s labels and all nine swatches per hue",
    (variant) => {
      const rendered = render(() => <ElmColorPrimitiveSample />);

      for (const hue of [
        "red",
        "orange",
        "yellow",
        "lime",
        "green",
        "cyan",
        "blue",
        "purple",
        "magenta",
        "gold",
      ]) {
        expect(rendered.getByText(`${hue} ${variant}`)).toBeInTheDocument();
        for (const step of [100, 200, 300, 400, 500, 600, 700, 800, 900]) {
          expect(
            rendered.getByTitle(
              `--elmethis-primitive-color-${hue}-${variant}-${step}`,
            ),
          ).toHaveTextContent(String(step));
        }
      }
    },
  );

  it("forwards a ref and native props while reactively merging class and style", () => {
    const [decorated, setDecorated] = createSignal(false);
    const onClick = vi.fn();
    let root: HTMLDivElement | undefined;
    const rendered = render(() => (
      <ElmColorPrimitiveSample
        ref={(element) => {
          root = element;
        }}
        data-testid="sample"
        aria-label="Primitive colors"
        class={decorated() ? "after" : "before"}
        style={{ width: decorated() ? "20rem" : "10rem" }}
        onClick={onClick}
      />
    ));
    const sample = rendered.getByTestId("sample");

    expect(sample).toBe(root);
    expect(sample).toHaveClass("before");
    expect(sample.style.width).toBe("10rem");
    expect(sample).toHaveAttribute("aria-label", "Primitive colors");

    fireEvent.click(sample);
    flush();
    expect(onClick).toHaveBeenCalledOnce();

    setDecorated(true);
    flush();
    expect(sample).toHaveClass("after");
    expect(sample).not.toHaveClass("before");
    expect(sample.style.width).toBe("20rem");
  });

  it("copies variable names and replaces the active feedback timer", async () => {
    vi.useFakeTimers();
    const writeText = mockClipboard();
    const { container } = render(() => <ElmColorPrimitiveSample />);
    const red = container.querySelector<HTMLElement>(
      '[data-copy-token="--elmethis-primitive-color-red-base-500"]',
    )!;
    const blue = container.querySelector<HTMLElement>(
      '[data-copy-token="--elmethis-primitive-color-blue-base-500"]',
    )!;

    fireEvent.click(red);
    await Promise.resolve();
    flush();
    expect(writeText).toHaveBeenLastCalledWith(
      "--elmethis-primitive-color-red-base-500",
    );
    expect(red).toHaveTextContent("copied!");

    vi.advanceTimersByTime(1000);
    fireEvent.click(blue);
    await Promise.resolve();
    flush();
    vi.advanceTimersByTime(500);

    expect(blue).toHaveTextContent("copied!");
    expect(red).not.toHaveTextContent("copied!");

    vi.advanceTimersByTime(999);
    expect(blue).toHaveTextContent("copied!");
    vi.advanceTimersByTime(1);
    flush();
    expect(blue).not.toHaveTextContent("copied!");
  });

  it("clears a pending feedback timer when disposed", async () => {
    vi.useFakeTimers();
    mockClipboard();
    const rendered = render(() => <ElmColorPrimitiveSample />);
    const swatch =
      rendered.container.querySelector<HTMLElement>("[data-copy-token]")!;

    fireEvent.click(swatch);
    await Promise.resolve();
    expect(vi.getTimerCount()).toBe(1);

    rendered.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
