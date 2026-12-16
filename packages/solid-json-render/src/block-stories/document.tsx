import type { Spec } from "@elmethis/json-render";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { elmethisBlockRegistry } from "../blocks";
import { Renderer } from "../index";

export function Document(props: { spec: Spec }) {
  return (
    <article
      style={{
        "max-width": "46rem",
        margin: "1rem auto",
        "line-height": "1.6",
        color: "var(--elmethis-color-neutral)",
      }}
    >
      <Renderer spec={props.spec} registry={elmethisBlockRegistry} />
    </article>
  );
}

// Show the actual JSON input, rather than the Storybook wrapper, in Docs.
export const blockMeta = {
  component: Document,
  parameters: {
    layout: "padded",
    docs: {
      source: {
        language: "json",
        transform: (_source: string, { args }: { args: { spec: Spec } }) =>
          JSON.stringify(args.spec, null, 2),
      },
    },
  },
} satisfies Meta<typeof Document>;

export type BlockStory = StoryObj<typeof blockMeta>;
