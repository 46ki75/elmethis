import { blockMeta, type BlockStory } from "./document";
import wave from "./wave.svg?no-inline";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Typography",
  tags: ["autodocs"],
};

/** Heading levels map to native h1–h6 elements. */
export const Heading: BlockStory = {
  args: {
    spec: {
      root: "outline",
      elements: {
        outline: {
          type: "Column",
          props: {},
          children: ["book", "chapter", "site", "pool", "sample", "detail"],
        },
        book: {
          type: "Heading",
          props: { level: 1, text: "Pacific shore surveys" },
        },
        chapter: {
          type: "Heading",
          props: { level: 2, text: "Spring field notes" },
        },
        site: { type: "Heading", props: { level: 3, text: "North cove" } },
        pool: { type: "Heading", props: { level: 4, text: "Middle shelf" } },
        sample: {
          type: "Heading",
          props: { level: 5, text: "Morning sample" },
        },
        detail: {
          type: "Heading",
          props: { level: 6, text: "Water temperature" },
        },
      },
    },
  },
};

/** Plain text can precede inline children. */
export const Paragraph: BlockStory = {
  args: {
    spec: {
      root: "observation",
      elements: {
        observation: {
          type: "Paragraph",
          props: {
            text: "As the tide dropped, the anemones folded their tentacles inward. Only the ones in ",
          },
          children: ["shade", "end"],
        },
        shade: {
          type: "RichText",
          props: { text: "deep shade", decoration: ["italic"] },
        },
        end: { type: "RichText", props: { text: " stayed open." } },
      },
    },
  },
};

/** Separate two observations without introducing another heading. */
export const Divider: BlockStory = {
  args: {
    spec: {
      root: "log",
      elements: {
        log: { type: "Column", props: {}, children: ["ebb", "rule", "flood"] },
        ebb: {
          type: "Paragraph",
          props: { text: "08:45 · The last wave drains off the middle shelf." },
        },
        rule: { type: "Divider", props: {} },
        flood: {
          type: "Paragraph",
          props: { text: "09:40 · Water spills back into the channel." },
        },
      },
    },
  },
};

/** A quotation can contain several blocks, including a separate attribution. */
export const BlockQuote: BlockStory = {
  args: {
    spec: {
      root: "quote",
      elements: {
        quote: {
          type: "BlockQuote",
          props: {},
          children: ["excerpt", "author"],
        },
        excerpt: {
          type: "Paragraph",
          props: {
            text: "We almost missed the crab. It was carrying a piece of kelp twice its size.",
          },
        },
        author: {
          type: "RichText",
          props: {
            text: "— North cove field journal, 09:20",
            decoration: ["italic"],
          },
        },
      },
    },
  },
};

/** Compare the five severity levels. */
export const Callout: BlockStory = {
  args: {
    spec: {
      root: "alerts",
      state: {
        alerts: [
          { type: "note", text: "All times are local to the station." },
          { type: "tip", text: "Use a polarizing filter to reduce glare." },
          { type: "important", text: "Take each reading at the same depth." },
          {
            type: "warning",
            text: "The channel fills quickly after low tide.",
          },
          { type: "caution", text: "Wet rocks can be slippery." },
        ],
      },
      elements: {
        alerts: {
          type: "Column",
          props: {},
          children: ["alert"],
          repeat: { statePath: "/alerts", key: "type" },
        },
        alert: {
          type: "Callout",
          props: { type: { $item: "type" } },
          children: ["message"],
        },
        message: { type: "Paragraph", props: { text: { $item: "text" } } },
      },
    },
  },
};

/** Filled and outlined callouts with emoji and image icons. */
export const NotionCallout: BlockStory = {
  args: {
    spec: {
      root: "notes",
      elements: {
        notes: { type: "Column", props: {}, children: ["shells", "tide"] },
        shells: {
          type: "NotionCallout",
          props: {
            color: "orange",
            variant: "filled",
            icon: { kind: "emoji", emoji: "🐚" },
          },
          children: ["reminder"],
        },
        reminder: {
          type: "Paragraph",
          props: { text: "Leave empty shells for hermit crabs." },
        },
        tide: {
          type: "NotionCallout",
          props: {
            color: "blue",
            variant: "outlined",
            icon: { kind: "image", src: wave, alt: "Tide" },
          },
          children: ["time"],
        },
        time: {
          type: "Paragraph",
          props: { text: "The next high tide is at 15:00." },
        },
      },
    },
  },
};
