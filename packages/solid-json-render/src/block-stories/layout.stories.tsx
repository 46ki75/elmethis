import { blockMeta, type BlockStory } from "./document";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Layout",
  tags: ["autodocs"],
};

/** A vertical stack with centered children. */
export const Column: BlockStory = {
  args: {
    spec: {
      root: "station",
      elements: {
        station: {
          type: "Column",
          props: { align: "center" },
          children: ["code", "name", "location"],
        },
        code: {
          type: "RichText",
          props: { text: "NC-03", decoration: ["code"] },
        },
        name: { type: "Heading", props: { level: 2, text: "Upper basin" } },
        location: {
          type: "Paragraph",
          props: { text: "North cove · 80 m from the trailhead" },
        },
      },
    },
  },
};

/** The field notes take twice as much space as the equipment column. */
export const ColumnList: BlockStory = {
  args: {
    spec: {
      root: "spread",
      elements: {
        spread: { type: "ColumnList", props: {}, children: ["notes", "kit"] },
        notes: {
          type: "Column",
          props: { widthRatio: 2 },
          children: ["site", "description"],
        },
        site: { type: "Heading", props: { level: 3, text: "Middle shelf" } },
        description: {
          type: "Paragraph",
          props: {
            text: "A shallow channel connects two pools at high tide. Photograph the channel from the same rock on each visit.",
          },
        },
        kit: {
          type: "Column",
          props: { widthRatio: 1 },
          children: ["kitTitle", "gear"],
        },
        kitTitle: { type: "Heading", props: { level: 3, text: "Equipment" } },
        gear: {
          type: "Paragraph",
          props: { text: "Camera, scale bar and field notebook" },
        },
      },
    },
  },
};

/** Distribute a station name, its reading and a timestamp across one line. */
export const Row: BlockStory = {
  args: {
    spec: {
      root: "reading",
      elements: {
        reading: {
          type: "Row",
          props: { align: "center", justify: "space-between" },
          children: ["pool", "temperature", "time"],
        },
        pool: {
          type: "RichText",
          props: { text: "North ledge", decoration: ["bold"] },
        },
        temperature: {
          type: "RichText",
          props: {
            text: "15.2 °C",
            color: "var(--elmethis-color-accent-info)",
          },
        },
        time: {
          type: "RichText",
          props: { text: "09:15", decoration: ["code"] },
        },
      },
    },
  },
};
