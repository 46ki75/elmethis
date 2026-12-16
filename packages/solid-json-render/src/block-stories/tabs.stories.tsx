import { blockMeta, type BlockStory } from "./document";
import wave from "./wave.svg?no-inline";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Tabs",
  tags: ["autodocs"],
};

/** Switch tabs to update the selected value in the document state. */
export const ContentTabs: BlockStory = {
  args: {
    spec: {
      root: "schedule",
      state: { tide: "low" },
      elements: {
        schedule: {
          type: "Column",
          props: {},
          children: ["tabs", "selection"],
        },
        tabs: {
          type: "ContentTabs",
          props: { value: { $bindState: "/tide" } },
          slots: { labels: ["lowLabel", "highLabel"] },
          children: ["low", "high"],
        },
        lowLabel: {
          type: "ContentTabLabel",
          props: { value: "low", text: "Low tide" },
        },
        highLabel: {
          type: "ContentTabLabel",
          props: { value: "high", text: "High tide" },
        },
        low: {
          type: "ContentTab",
          props: { value: "low", text: "09:00 · Survey the exposed pools." },
        },
        high: {
          type: "ContentTab",
          props: {
            value: "high",
            text: "15:00 · Photograph the cove from the overlook.",
          },
        },
        selection: {
          type: "RichText",
          props: {
            text: { $template: "Selected tide: ${/tide}" },
            decoration: ["code"],
          },
        },
      },
    },
  },
};

/** Label children can combine an icon and a formatted title. The value, not position, selects the panel. */
export const ContentTabLabel: BlockStory = {
  args: {
    spec: {
      root: "tabs",
      elements: {
        tabs: {
          type: "ContentTabs",
          props: { defaultValue: "sea" },
          slots: { labels: ["seaLabel", "windLabel"] },
          children: ["wind", "sea"],
        },
        seaLabel: {
          type: "ContentTabLabel",
          props: { value: "sea" },
          children: ["wave", "title"],
        },
        wave: { type: "Icon", props: { src: wave, alt: "" } },
        title: {
          type: "RichText",
          props: { text: "\u00a0Sea", decoration: ["bold"] },
        },
        windLabel: {
          type: "ContentTabLabel",
          props: { value: "wind", text: "Wind" },
        },
        wind: {
          type: "ContentTab",
          props: { value: "wind", text: "A light breeze from the west." },
        },
        sea: {
          type: "ContentTab",
          props: {
            value: "sea",
            text: "Small waves break along the outer reef.",
          },
        },
      },
    },
  },
};

/** A panel can contain a complete subtree. Checklist edits survive tab switches. */
export const ContentTab: BlockStory = {
  args: {
    spec: {
      root: "tabs",
      elements: {
        tabs: {
          type: "ContentTabs",
          props: { defaultValue: "before" },
          slots: { labels: ["beforeLabel", "afterLabel"] },
          children: ["before", "after"],
        },
        beforeLabel: {
          type: "ContentTabLabel",
          props: { value: "before", text: "Before the survey" },
        },
        afterLabel: {
          type: "ContentTabLabel",
          props: { value: "after", text: "After the survey" },
        },
        before: {
          type: "ContentTab",
          props: { value: "before" },
          children: ["gear", "time"],
        },
        gear: { type: "ToDo", props: { label: "Calibrate the probe" } },
        time: { type: "ToDo", props: { label: "Set the camera clock" } },
        after: {
          type: "ContentTab",
          props: { value: "after" },
          children: ["notes"],
        },
        notes: {
          type: "Paragraph",
          props: {
            text: "Match the timestamps on the photos to the readings in the notebook.",
          },
        },
      },
    },
  },
};
