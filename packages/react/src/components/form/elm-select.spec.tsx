import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { ElmSelect, type ElmSelectOption } from "./elm-select";

const OPTIONS: ElmSelectOption[] = [
  { id: "a", Content: () => "Apple" },
  { id: "b", Content: () => <strong>Banana</strong> },
];

describe("[SSR] ElmSelect", () => {
  it("renders the label and placeholder when nothing is selected", () => {
    const html = renderToStaticMarkup(
      <ElmSelect
        label="Pick a model"
        placeholder="Choose one"
        options={OPTIONS}
      />,
    );
    expect(html).toContain("Pick a model");
    expect(html).toContain("Choose one");
  });

  it("renders selected option content in both the preview and menu", () => {
    const html = renderToStaticMarkup(
      <ElmSelect label="Pick" selectedOptionId="b" options={OPTIONS} />,
    );
    expect(html.match(/<strong>Banana<\/strong>/g)).toHaveLength(2);
  });
});
