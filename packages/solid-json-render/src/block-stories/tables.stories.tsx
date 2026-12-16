import { blockMeta, type BlockStory } from "./document";

export default {
  ...blockMeta,
  title: "JSON Render/Block Types/Tables",
  tags: ["autodocs"],
};

/** The header slot supplies column headings. The first body column labels each row. */
export const Table: BlockStory = {
  args: {
    spec: {
      root: "tides",
      elements: {
        tides: {
          type: "Table",
          props: {
            caption: "North cove · Predicted tide heights",
            hasColumnHeader: true,
          },
          slots: { header: ["head"] },
          children: ["low", "high"],
        },
        head: {
          type: "TableRow",
          props: {},
          children: ["event", "time", "height"],
        },
        event: { type: "TableCell", props: { text: "Tide" } },
        time: { type: "TableCell", props: { text: "Local time" } },
        height: { type: "TableCell", props: { text: "Height" } },
        low: {
          type: "TableRow",
          props: {},
          children: ["lowLabel", "morning", "minimum"],
        },
        lowLabel: { type: "TableCell", props: { text: "Low" } },
        morning: { type: "TableCell", props: { text: "09:00" } },
        minimum: { type: "TableCell", props: { text: "0.3 m" } },
        high: {
          type: "TableRow",
          props: {},
          children: ["highLabel", "afternoon", "maximum"],
        },
        highLabel: { type: "TableCell", props: { text: "High" } },
        afternoon: { type: "TableCell", props: { text: "15:00" } },
        maximum: { type: "TableCell", props: { text: "2.1 m" } },
      },
    },
  },
};

/** One keyed body row per station, with a single static header row. */
export const TableRow: BlockStory = {
  args: {
    spec: {
      root: "survey",
      state: {
        stations: [
          { site: "North ledge", count: 6 },
          { site: "Middle shelf", count: 11 },
          { site: "Upper basin", count: 2 },
        ],
      },
      elements: {
        survey: {
          type: "Table",
          props: { caption: "Limpet counts" },
          slots: { header: ["head"] },
          repeat: { statePath: "/stations", key: "site" },
          children: ["row"],
        },
        head: {
          type: "TableRow",
          props: {},
          children: ["siteTitle", "countTitle"],
        },
        siteTitle: { type: "TableCell", props: { text: "Station" } },
        countTitle: { type: "TableCell", props: { text: "Limpets" } },
        row: { type: "TableRow", props: {}, children: ["site", "count"] },
        site: { type: "TableCell", props: { text: { $item: "site" } } },
        count: {
          type: "TableCell",
          props: { text: { $template: "${count}" } },
        },
      },
    },
  },
};

/** Mark individual cells as headers and use inline children for a formatted value. */
export const TableCell: BlockStory = {
  args: {
    spec: {
      root: "sample",
      elements: {
        sample: {
          type: "Table",
          props: { caption: "Sample NC-03" },
          children: ["location", "status"],
        },
        location: {
          type: "TableRow",
          props: {},
          children: ["poolLabel", "pool"],
        },
        poolLabel: {
          type: "TableCell",
          props: { text: "Pool", isHeader: true },
        },
        pool: { type: "TableCell", props: { text: "Upper basin" } },
        status: {
          type: "TableRow",
          props: {},
          children: ["statusLabel", "result"],
        },
        statusLabel: {
          type: "TableCell",
          props: { text: "Status", isHeader: true },
        },
        result: { type: "TableCell", props: {}, children: ["verified"] },
        verified: {
          type: "RichText",
          props: {
            text: "Verified",
            color: "var(--elmethis-color-accent-success)",
            decoration: ["bold"],
          },
        },
      },
    },
  },
};
