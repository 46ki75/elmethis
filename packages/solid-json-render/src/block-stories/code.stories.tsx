import { blockMeta, type BlockStory } from "./document";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Code and Math",
  tags: ["autodocs"],
};

/** Supply a language for highlighting and a caption for the filename. */
export const CodeBlock: BlockStory = {
  args: {
    spec: {
      root: "script",
      elements: {
        script: {
          type: "CodeBlock",
          props: {
            language: "typescript",
            caption: "temperature-range.ts",
            code: `function range(readings: number[]) {
  return Math.max(...readings) - Math.min(...readings);
}

const delta = range([15.2, 16.8, 18.1]);
console.log(delta.toFixed(1)); // 2.9`,
          },
        },
      },
    },
  },
};

/** Supply the expression directly, without Markdown math delimiters. */
export const Katex: BlockStory = {
  name: "KaTeX",
  args: {
    spec: {
      root: "range",
      elements: {
        range: {
          type: "Katex",
          props: {
            expression: String.raw`\Delta T = T_{\max} - T_{\min} = 18.1 - 15.2 = 2.9\,{}^\circ\mathrm{C}`,
          },
        },
      },
    },
  },
};

/** The registry highlights Mermaid source without executing a diagram renderer. */
export const Mermaid: BlockStory = {
  args: {
    spec: {
      root: "flow",
      elements: {
        flow: {
          type: "Mermaid",
          props: {
            code: `flowchart TD
  A[Read probe] --> B{Stable?}
  B -->|Yes| C[Record temperature]
  B -->|No| D[Wait 10 seconds]
  D --> A`,
          },
        },
      },
    },
  },
};
