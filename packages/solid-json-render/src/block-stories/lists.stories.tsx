import { blockMeta, type BlockStory } from "./document";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Lists and Controls",
  tags: ["autodocs"],
};

/** Number a sequence of steps or use bullets for an inventory. */
export const List: BlockStory = {
  args: {
    spec: {
      root: "survey",
      elements: {
        survey: {
          type: "Column",
          props: {},
          children: ["kit", "gear", "method", "steps"],
        },
        kit: { type: "Heading", props: { level: 3, text: "Bring along" } },
        gear: {
          type: "List",
          props: { style: "unordered" },
          children: ["probe", "book"],
        },
        probe: { type: "ListItem", props: { text: "Temperature probe" } },
        book: { type: "ListItem", props: { text: "Waterproof notebook" } },
        method: { type: "Heading", props: { level: 3, text: "At each pool" } },
        steps: {
          type: "List",
          props: { style: "ordered" },
          children: ["wait", "write"],
        },
        wait: {
          type: "ListItem",
          props: { text: "Wait for the reading to stabilize." },
        },
        write: {
          type: "ListItem",
          props: { text: "Record the time and temperature." },
        },
      },
    },
  },
};

/** A single list item can hold inline formatting and a nested list. */
export const ListItem: BlockStory = {
  args: {
    spec: {
      root: "pools",
      elements: {
        pools: { type: "List", props: {}, children: ["ledge", "basin"] },
        ledge: { type: "ListItem", props: {}, children: ["name", "species"] },
        name: {
          type: "RichText",
          props: { text: "North ledge", decoration: ["bold"] },
        },
        species: { type: "List", props: {}, children: ["limpets", "snails"] },
        limpets: { type: "ListItem", props: { text: "Six limpets" } },
        snails: { type: "ListItem", props: { text: "Three turban snails" } },
        basin: {
          type: "ListItem",
          props: { text: "Upper basin — not yet surveyed" },
        },
      },
    },
  },
};

/** Each task writes back to its own row. Check a task to reveal its next step. */
export const ToDo: BlockStory = {
  args: {
    spec: {
      root: "checklist",
      state: {
        tasks: [
          {
            label: "Charge the camera",
            done: true,
            next: "Pack the spare battery.",
          },
          {
            label: "Label the sample bottles",
            done: false,
            next: "Place the bottles in the cooler.",
          },
        ],
      },
      elements: {
        checklist: {
          type: "Column",
          props: {},
          repeat: { statePath: "/tasks", key: "label" },
          children: ["task"],
        },
        task: {
          type: "ToDo",
          props: { label: { $item: "label" }, checked: { $bindItem: "done" } },
          children: ["next"],
        },
        next: {
          type: "Paragraph",
          props: { text: { $item: "next" } },
          visible: { $item: "done" },
        },
      },
    },
  },
};

/** Compare a bound disclosure with a rich summary and an uncontrolled one with plain text. */
export const Toggle: BlockStory = {
  args: {
    spec: {
      root: "guide",
      state: { expanded: true },
      elements: {
        guide: { type: "Column", props: {}, children: ["where", "when"] },
        where: {
          type: "Toggle",
          props: { open: { $bindState: "/expanded" } },
          slots: { summary: ["question"] },
          children: ["route"],
        },
        question: {
          type: "RichText",
          props: { text: "Where do we meet?", decoration: ["bold"] },
        },
        route: {
          type: "Paragraph",
          props: { text: "At the blue flag by the north trailhead." },
        },
        when: {
          type: "Toggle",
          props: { summary: "When does the survey start?" },
          children: ["time"],
        },
        time: {
          type: "Paragraph",
          props: { text: "At 08:30, half an hour before low tide." },
        },
      },
    },
  },
};
