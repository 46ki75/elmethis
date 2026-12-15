import type { Spec } from "@elmethis/json-render";
import type { Meta, StoryObj } from "storybook-solidjs-vite";

import { elmethisBlockRegistry } from "./blocks";
import { Renderer } from "./index";
import { StreamingDocument } from "./streaming-document";
import tideChart from "./tide-chart.svg?no-inline";

function Document(props: { spec: Spec }) {
  return (
    <article
      style={{
        "max-width": "46rem",
        margin: "1rem auto",
        "line-height": "1.6",
      }}
    >
      <Renderer spec={props.spec} registry={elmethisBlockRegistry} />
    </article>
  );
}

const meta = {
  title: "JSON Render/Elmethis Blocks",
  component: Document,
  tags: ["autodocs"],
  parameters: { layout: "padded", docs: { iframeHeight: "640px" } },
} satisfies Meta<typeof Document>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A Notion-style field notebook. Check the task to reveal the meeting point. */
export const NotionPage: Story = {
  args: {
    spec: {
      root: "page",
      state: { packed: false },
      elements: {
        page: {
          type: "Column",
          props: {},
          children: [
            "title",
            "intro",
            "note",
            "plan",
            "steps",
            "divider",
            "packing",
            "meeting",
          ],
        },
        title: {
          type: "Heading",
          props: { level: 1, text: "Tide pool field notes" },
        },
        intro: {
          type: "Paragraph",
          props: {},
          children: ["date", "description", "guide"],
        },
        date: {
          type: "RichText",
          props: { text: "Saturday · 08:30", decoration: ["bold"] },
        },
        description: {
          type: "RichText",
          props: {
            text: " — Survey the north cove at low tide. Before heading out, read the ",
          },
        },
        guide: {
          type: "LinkText",
          props: {
            text: "NOAA tide pool guide.",
            href: "https://oceanservice.noaa.gov/facts/tide-pool.html",
          },
        },
        note: {
          type: "NotionCallout",
          props: { color: "blue", icon: { kind: "emoji", emoji: "🐚" } },
          children: ["reminder"],
        },
        reminder: {
          type: "Paragraph",
          props: {
            text: "Photograph each pool before taking measurements. Leave shells and rocks where you find them.",
          },
        },
        plan: { type: "Heading", props: { level: 2, text: "Sampling plan" } },
        steps: {
          type: "List",
          props: { style: "ordered" },
          children: ["mark", "measure", "return"],
        },
        mark: {
          type: "ListItem",
          props: { text: "Mark three pools along the transect." },
        },
        measure: {
          type: "ListItem",
          props: { text: "Record temperature and salinity at each stop." },
        },
        return: {
          type: "ListItem",
          props: { text: "Return to the trail by 10:00." },
        },
        divider: { type: "Divider", props: {} },
        packing: {
          type: "ToDo",
          props: {
            label: "Pack the sample kit",
            checked: { $bindState: "/packed" },
          },
        },
        meeting: {
          type: "Toggle",
          props: {},
          slots: { summary: ["summary"] },
          children: ["location"],
          visible: { $state: "/packed" },
        },
        summary: {
          type: "RichText",
          props: { text: "Meeting point", decoration: ["bold"] },
        },
        location: { type: "BlockQuote", props: {}, children: ["quote"] },
        quote: {
          type: "Paragraph",
          props: { text: "Look for the blue flag at the north trailhead." },
        },
      },
    },
  },
};

/** Check the task while JSONL patches arrive. New readings preserve your edit. */
export const Streaming: StoryObj<typeof StreamingDocument> = {
  render: () => <StreamingDocument />,
  parameters: { controls: { disable: true } },
};

/** The header slot renders once. Each state row repeats the same body template. */
export const TablesAndTabs: Story = {
  args: {
    spec: {
      root: "tabs",
      state: {
        tab: "readings",
        pools: [
          { name: "North ledge", temp: "15.2 °C", salinity: "32 ppt" },
          { name: "Middle shelf", temp: "16.8 °C", salinity: "34 ppt" },
          { name: "Upper basin", temp: "18.1 °C", salinity: "36 ppt" },
        ],
      },
      elements: {
        tabs: {
          type: "ContentTabs",
          props: { value: { $bindState: "/tab" } },
          slots: { labels: ["readingsLabel", "notesLabel"] },
          children: ["readings", "notes"],
        },
        readingsLabel: {
          type: "ContentTabLabel",
          props: { value: "readings", text: "Readings" },
        },
        notesLabel: {
          type: "ContentTabLabel",
          props: { value: "notes", text: "Observations" },
        },
        readings: {
          type: "ContentTab",
          props: { value: "readings" },
          children: ["table"],
        },
        table: {
          type: "Table",
          props: { caption: "North cove · 09:15", hasColumnHeader: true },
          slots: { header: ["head"] },
          children: ["row"],
          repeat: { statePath: "/pools", key: "name" },
        },
        head: {
          type: "TableRow",
          props: {},
          children: ["poolHeading", "tempHeading", "saltHeading"],
        },
        poolHeading: { type: "TableCell", props: { text: "Pool" } },
        tempHeading: { type: "TableCell", props: { text: "Temperature" } },
        saltHeading: { type: "TableCell", props: { text: "Salinity" } },
        row: {
          type: "TableRow",
          props: {},
          children: ["pool", "temp", "salt"],
        },
        pool: { type: "TableCell", props: { text: { $item: "name" } } },
        temp: { type: "TableCell", props: { text: { $item: "temp" } } },
        salt: { type: "TableCell", props: { text: { $item: "salinity" } } },
        notes: {
          type: "ContentTab",
          props: { value: "notes" },
          children: ["columns"],
        },
        columns: { type: "ColumnList", props: {}, children: ["left", "right"] },
        left: {
          type: "Column",
          props: { widthRatio: 2 },
          children: ["finding"],
        },
        finding: {
          type: "Paragraph",
          props: {
            text: "The upper basin was warmer and saltier than the shaded pool on the north ledge.",
          },
        },
        right: { type: "Column", props: {}, children: ["followUp"] },
        followUp: {
          type: "Callout",
          props: { type: "tip" },
          children: ["tip"],
        },
        tip: { type: "Paragraph", props: { text: "Repeat after high tide." } },
      },
    },
  },
};

export const CodeAndMath: Story = {
  args: {
    spec: {
      root: "page",
      elements: {
        page: {
          type: "Column",
          props: {},
          children: ["title", "formula", "example", "pipeline"],
        },
        title: {
          type: "Heading",
          props: { level: 2, text: "Mean water temperature" },
        },
        formula: {
          type: "Katex",
          props: {
            expression: String.raw`\bar T = \frac{1}{n}\sum_{i=1}^{n} T_i`,
          },
        },
        example: {
          type: "CodeBlock",
          props: {
            language: "typescript",
            caption: "mean.ts",
            code: "const readings = [15.2, 16.8, 18.1];\nconst mean = readings.reduce((a, b) => a + b) / readings.length;",
          },
        },
        pipeline: {
          type: "Mermaid",
          props: { code: "flowchart LR\n  Sample --> Average --> Report" },
        },
      },
    },
  },
};

export const MediaAndEmbeds: Story = {
  args: {
    spec: {
      root: "page",
      elements: {
        page: {
          type: "Column",
          props: {},
          children: ["chart", "file", "embed", "bookmark"],
        },
        chart: {
          type: "BlockImage",
          props: {
            src: tideChart,
            alt: "Tide dropping to a minimum at 09:00, then rising",
            caption: "Illustrative tide heights · North cove",
          },
        },
        file: {
          type: "File",
          props: { src: tideChart, name: "tide-chart.svg" },
        },
        embed: {
          type: "Html",
          props: {
            title: "Low tide forecast",
            height: 80,
            html: '<p style="font: 16px system-ui; color: #206585; background: #e0f4f8; padding: 12px; margin: 0">Low tide at <strong>09:00</strong> · 0.3 m</p>',
          },
        },
        bookmark: {
          type: "Bookmark",
          props: {
            url: "https://tidesandcurrents.noaa.gov/",
            title: "NOAA Tides & Currents",
            description: "Find predictions for a nearby tide station.",
          },
        },
      },
    },
  },
};
