import { blockMeta, type BlockStory } from "./document";
import wave from "./wave.svg?no-inline";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Inline",
  tags: ["autodocs"],
};

/** Combine decorations on a run and use ruby to annotate a term. */
export const RichText: BlockStory = {
  args: {
    spec: {
      root: "entry",
      elements: {
        entry: {
          type: "Paragraph",
          props: {},
          children: [
            "label",
            "species",
            "correction",
            "arrow",
            "count",
            "shortcut",
            "key",
            "save",
            "file",
          ],
        },
        label: {
          type: "RichText",
          props: { text: "Count: ", decoration: ["bold"] },
        },
        species: {
          type: "RichText",
          props: {
            text: "Pisaster ochraceus",
            ruby: "ochre sea star",
            decoration: ["italic", "underline"],
          },
        },
        correction: {
          type: "RichText",
          props: { text: " 12", decoration: ["strikethrough"] },
        },
        arrow: { type: "RichText", props: { text: " → " } },
        count: {
          type: "RichText",
          props: {
            text: "14",
            decoration: ["bold"],
            backgroundColor: "var(--elmethis-color-accent-link-surface)",
          },
        },
        shortcut: { type: "RichText", props: { text: ". Press " } },
        key: {
          type: "RichText",
          props: { text: "Enter", decoration: ["kbd"] },
        },
        save: { type: "RichText", props: { text: " to save to " } },
        file: {
          type: "RichText",
          props: { text: "counts.csv", decoration: ["code"] },
        },
      },
    },
  },
};

/** An inline external link with an optional local icon. */
export const LinkText: BlockStory = {
  args: {
    spec: {
      root: "reference",
      elements: {
        reference: {
          type: "Paragraph",
          props: { text: "Plan your visit with " },
          children: ["link"],
        },
        link: {
          type: "LinkText",
          props: {
            text: "NOAA Tides & Currents",
            href: "https://tidesandcurrents.noaa.gov/",
            favicon: wave,
          },
        },
      },
    },
  },
};

/** A small image alongside a line of text, not a full-width figure. */
export const Icon: BlockStory = {
  args: {
    spec: {
      root: "forecast",
      elements: {
        forecast: { type: "Paragraph", props: {}, children: ["wave", "time"] },
        wave: { type: "Icon", props: { src: wave, alt: "Tide forecast" } },
        time: {
          type: "RichText",
          props: { text: " Low tide at 09:00 · 0.3 m" },
        },
      },
    },
  },
};
