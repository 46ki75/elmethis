import { fireEvent, render } from "@solidjs/testing-library";
import { page } from "vitest/browser";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ElmColorPrimitiveSample } from "./elm-color-primitive-sample";
import { ElmColorSemanticSample } from "./elm-color-semantic-sample";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("[Browser] color samples", () => {
  it.each([
    ["--elmethis-primitive-color-red-base-200", "#dbc1c0"],
    ["--elmethis-primitive-color-green-muted-100", "#e2e7e4"],
    ["--elmethis-primitive-color-green-muted-500", "#7c9083"],
  ])("copies the computed hex value of %s", async (token, hex) => {
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockResolvedValue();
    const rendered = render(() => <ElmColorPrimitiveSample />);
    const screen = page.elementLocator(rendered.baseElement);

    await screen.getByRole("button").click();
    await screen.getByTitle(token).click();

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(hex));
    expect(rendered.getByTitle(token)).toHaveTextContent("copied!");
  });

  it.each([
    ["--elmethis-color-surface-base", "#efecea", "#393e46"],
    ["--elmethis-color-accent-success-surface", "#6598781a", "#6598781a"],
    ["--elmethis-color-display-red-surface", "#ae6e6e1a", "#ae6e6e1a"],
    ["--elmethis-color-display-lime-surface", "#86a25a1a", "#86a25a1a"],
    ["--elmethis-color-display-purple-surface", "#8d799f1a", "#8d799f1a"],
  ])(
    "resolves %s inside each swatch's theme panel",
    async (token, light, dark) => {
      const writeText = vi
        .spyOn(navigator.clipboard, "writeText")
        .mockResolvedValue();
      const rendered = render(() => <ElmColorSemanticSample />);
      const screen = page.elementLocator(rendered.baseElement);
      const lightTarget = rendered.container.querySelector<HTMLElement>(
        `[data-theme="light"] [data-copy-token="${token}"]`,
      )!;
      const darkTarget = rendered.container.querySelector<HTMLElement>(
        `[data-theme="dark"] [data-copy-token="${token}"]`,
      )!;

      await screen.getByRole("button").click();
      fireEvent.click(lightTarget);
      fireEvent.click(darkTarget);

      await vi.waitFor(() => {
        expect(writeText).toHaveBeenNthCalledWith(1, light);
        expect(writeText).toHaveBeenNthCalledWith(2, dark);
      });
    },
  );
});
