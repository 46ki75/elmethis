import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";

import { ElmColorPrimitiveSample } from "./elm-color-primitive-sample";

// ---------------------------------------------------------------------------
// [CSR]
//
// Smoke-level coverage: the sample renders a swatch grid of `--elmethis-
// primitive-color-*` tokens plus a copy-mode toggle. We assert representative
// swatches are stamped with their `data-copy-token` (the delegated click
// handler keys off this attribute) and that the toggle reflects the default
// "variable name" mode. Clipboard / hex-resolution behavior needs real
// `navigator.clipboard` + computed styles, so it's left to browser coverage.
// ---------------------------------------------------------------------------
describe("[CSR] ElmColorPrimitiveSample", () => {
  it("renders swatches stamped with their primitive token names", () => {
    const { container } = render(<ElmColorPrimitiveSample />);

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
          container.querySelector(
            `[data-copy-token="--elmethis-primitive-color-${hue}-base-${step}"]`,
          ),
        ).not.toBeNull();
      }
    }
    expect(
      container.querySelector(
        '[data-copy-token="--elmethis-primitive-color-slate-700"]',
      ),
    ).not.toBeNull();
    // Section title for the base scale.
    expect(container.textContent).toContain("red base");
  });

  it.each(["muted", "vivid"])(
    "renders %s labels and all nine swatches per hue",
    (variant) => {
      const { getByText, queryByTitle } = render(<ElmColorPrimitiveSample />);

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
        expect(getByText(`${hue} ${variant}`)).toBeInTheDocument();
        for (const step of [100, 200, 300, 400, 500, 600, 700, 800, 900]) {
          const token = `--elmethis-primitive-color-${hue}-${variant}-${step}`;
          expect(queryByTitle(token)).toHaveAttribute("data-copy-token", token);
        }
      }
    },
  );

  it("defaults the copy-mode toggle to variable-name mode", () => {
    const { container } = render(<ElmColorPrimitiveSample />);
    expect(container.textContent).toContain("variable name");
  });

  it("forwards a custom class onto the root", () => {
    const { container } = render(
      <ElmColorPrimitiveSample className="custom-root" />,
    );
    expect(container.firstElementChild).toHaveClass("custom-root");
  });
});

// ---------------------------------------------------------------------------
// [SSR] — the server shell must contain the swatch tokens so a resumed client
// can wire up the delegated click handler against the already-present markup.
// ---------------------------------------------------------------------------
describe("[SSR] ElmColorPrimitiveSample", () => {
  it("server HTML includes the primitive swatch tokens", () => {
    const html = renderToStaticMarkup(<ElmColorPrimitiveSample />);
    expect(html).toContain("--elmethis-primitive-color-blue-base-500");
    expect(html).toContain("--elmethis-primitive-color-blue-muted-500");
  });
});
