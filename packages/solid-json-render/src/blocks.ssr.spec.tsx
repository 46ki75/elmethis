import type { Spec } from "@elmethis/json-render";
import { renderToStream, renderToString } from "@solidjs/web";
import { expect, it } from "vitest";

import { elmethisBlockRegistry } from "./blocks";
import { CodeAndMath } from "./blocks.stories";
import { Renderer } from "./index";

it("[SSR] streams highlighted code alongside the display equation", async () => {
  const html = await renderToStream(() => (
    <Renderer registry={elmethisBlockRegistry} spec={CodeAndMath.args.spec} />
  ));
  expect(html).toContain("<math");
  expect(html).toContain("mean.ts");
  expect(html).toContain("--shiki-dark");
});

it("[SSR] renders media and an explicit placeholder without browser APIs", () => {
  const spec: Spec = {
    root: "row",
    elements: {
      row: {
        type: "Row",
        props: {},
        children: ["icon", "audio", "video", "unknown"],
      },
      icon: { type: "Icon", props: { src: "/logo.svg", alt: "Logo" } },
      audio: { type: "Audio", props: { src: "/waves.mp3", title: "Waves" } },
      video: {
        type: "Video",
        props: { src: "/cove.mp4", caption: "North cove" },
      },
      unknown: { type: "Unsupported", props: { details: "<unknown>" } },
    },
  };
  const html = renderToString(() => (
    <Renderer registry={elmethisBlockRegistry} spec={spec} />
  ));
  expect(html).toContain('alt="Logo"');
  expect(html).toContain('src="/waves.mp3"');
  expect(html).toContain('src="/cove.mp4"');
  expect(html).toContain("<figcaption>North cove</figcaption>");
  expect(html).toContain("&lt;unknown");
});

it("[SSR] renders table slots and repeated body rows with scoped headers", () => {
  const spec: Spec = {
    root: "table",
    state: { rows: [{ name: "A < B", status: "Ready" }] },
    elements: {
      table: {
        type: "Table",
        props: { hasColumnHeader: true },
        slots: { header: ["head"] },
        children: ["row"],
        repeat: { statePath: "/rows" },
      },
      head: { type: "TableRow", props: {}, children: ["title", "status"] },
      title: { type: "TableCell", props: { text: "Name" } },
      status: { type: "TableCell", props: { text: "Status" } },
      row: { type: "TableRow", props: {}, children: ["name", "value"] },
      name: { type: "TableCell", props: { text: { $item: "name" } } },
      value: { type: "TableCell", props: {}, children: ["text"] },
      text: {
        type: "RichText",
        props: { text: { $item: "status" }, decoration: ["bold"] },
      },
    },
  };
  const html = renderToString(() => (
    <Renderer registry={elmethisBlockRegistry} spec={spec} />
  ));
  expect(html.match(/scope="col"/g)).toHaveLength(2);
  expect(html).toMatch(/<tbody.*<th[^>]*scope="row".*A &lt; B/);
  expect(html).toMatch(/<td[^>]*>.*<strong>Ready<\/strong>/);
});
