import { defineCatalog } from "@json-render/core";
// Vite can prebundle the UI library's Zod 3 under the bare "zod" specifier.
import { z } from "zod/v4";

import { schema } from "./schema";

/** Document blocks for JSON Render specs, not raw Notion API responses. */
export const elmethisBlockCatalog = /* @__PURE__ */ createBlockCatalog();

function createBlockCatalog() {
  // Resolve relative references as a browser would, including whitespace in schemes.
  const url = z
    .string()
    .trim()
    .min(1)
    .refine((value) => {
      const parsed = URL.parse(value, "https://example.org/");
      return parsed?.protocol === "https:" || parsed?.protocol === "http:";
    }, "Expected an HTTP(S) URL or a relative reference");
  // JSON Schema patterns don't carry the JavaScript case-insensitive flag.
  const color = z
    .string()
    .regex(/^(?:#[\da-fA-F]{3,8}|[a-zA-Z]+|[vV][aA][rR]\(--[\w-]+\))$/)
    .optional();
  const colors = { color, backgroundColor: color };
  const text = z.string().optional();
  const empty = z.strictObject({});
  const image = { src: url, alt: z.string().optional() };
  const dimensions = {
    width: z.int().positive().optional(),
    height: z.int().positive().optional(),
  };
  const media = {
    src: url,
    title: z.string().optional(),
    loop: z.boolean().optional(),
    autoPlay: z.boolean().optional(),
  };
  const alignment = {
    align: z.enum(["start", "end", "center", "stretch"]).optional(),
    justify: z
      .enum([
        "start",
        "end",
        "center",
        "space-between",
        "space-around",
        "space-evenly",
      ])
      .optional(),
  };
  const tab = z.strictObject({ value: z.string(), text });

  return defineCatalog(schema, {
    components: {
      Column: {
        props: z.strictObject({
          ...alignment,
          widthRatio: z.number().positive().optional(),
        }),
        slots: ["default"],
        description:
          "Vertical stack of blocks. Use as the document root or a weighted column in ColumnList.",
      },
      ColumnList: {
        props: empty,
        slots: ["default"],
        description: "Side-by-side Column children, sized by widthRatio.",
      },
      Row: {
        props: z.strictObject(alignment),
        slots: ["default"],
        description: "Horizontal row of blocks.",
      },
      RichText: {
        props: z.strictObject({
          text: z.string(),
          decoration: z
            .array(
              z.enum([
                "bold",
                "italic",
                "underline",
                "strikethrough",
                "code",
                "kbd",
              ]),
            )
            .optional(),
          ruby: z.string().optional(),
          ...colors,
        }),
        description:
          "Inline text run. Colors accept CSS names, hex or var(--token).",
      },
      LinkText: {
        props: z.strictObject({
          text: z.string(),
          href: url,
          favicon: url.optional(),
        }),
        description:
          "Inline link. Use HTTP(S) or relative URLs throughout the document.",
      },
      Icon: {
        props: z.strictObject(image),
        description: "Small inline image.",
      },
      Heading: {
        props: z.strictObject({
          level: z.union([
            z.literal(1),
            z.literal(2),
            z.literal(3),
            z.literal(4),
            z.literal(5),
            z.literal(6),
          ]),
          text,
        }),
        slots: ["default"],
        description: "Heading with plain text or inline children.",
      },
      Paragraph: {
        props: z.strictObject({ text, ...colors }),
        slots: ["default"],
        description:
          "Paragraph with plain text or RichText, LinkText and Icon children.",
      },
      Divider: { props: empty, description: "Horizontal section separator." },
      BlockQuote: {
        props: z.strictObject({ cite: url.optional() }),
        slots: ["default"],
        description: "Quoted blocks with an optional source URL.",
      },
      Callout: {
        props: z.strictObject({
          type: z
            .enum(["note", "tip", "important", "warning", "caution"])
            .optional(),
        }),
        slots: ["default"],
        description: "Alert with a severity icon.",
      },
      NotionCallout: {
        props: z.strictObject({
          icon: z
            .discriminatedUnion("kind", [
              z.strictObject({ kind: z.literal("emoji"), emoji: z.string() }),
              z.strictObject({ kind: z.literal("image"), ...image }),
            ])
            .optional(),
          color: z
            .enum([
              "default",
              "gray",
              "red",
              "orange",
              "yellow",
              "green",
              "cyan",
              "blue",
              "purple",
              "magenta",
            ])
            .optional(),
          variant: z.enum(["filled", "outlined"]).optional(),
        }),
        slots: ["default"],
        description: "Colored callout with an emoji or image icon.",
      },
      List: {
        props: z.strictObject({
          style: z.enum(["unordered", "ordered"]).optional(),
        }),
        slots: ["default"],
        description: "Bulleted or numbered list of ListItem children.",
      },
      ListItem: {
        props: z.strictObject({ text }),
        slots: ["default"],
        description: "List entry with text, inline children or nested blocks.",
      },
      ToDo: {
        props: z.strictObject({
          label: z.string(),
          checked: z.boolean().optional(),
          disabled: z.boolean().optional(),
        }),
        slots: ["default"],
        events: ["change"],
        description:
          "Task with optional nested blocks. Bind checked to persist edits.",
      },
      Toggle: {
        props: z.strictObject({
          summary: z.string().optional(),
          open: z.boolean().optional(),
        }),
        slots: ["default", "summary"],
        events: ["change"],
        description:
          "Disclosure with a summary string or inline summary slot. Bind open to control it.",
      },
      Table: {
        props: z.strictObject({
          caption: z.string().optional(),
          hasColumnHeader: z.boolean().optional(),
        }),
        slots: ["default", "header"],
        description:
          "TableRow children form the body. Put heading rows in the header slot. hasColumnHeader promotes the first body column to row headers.",
      },
      TableRow: {
        props: empty,
        slots: ["default"],
        description: "One row of TableCell children.",
      },
      TableCell: {
        props: z.strictObject({ text, isHeader: z.boolean().optional() }),
        slots: ["default"],
        description: "Table cell containing plain text or inline children.",
      },
      ContentTabs: {
        props: z.strictObject({
          value: z.string().optional(),
          defaultValue: z.string().optional(),
        }),
        slots: ["default", "labels"],
        events: ["change"],
        description:
          "ContentTabLabel elements in the labels slot select ContentTab children by value. The initial value defaults to '0'.",
      },
      ContentTabLabel: {
        props: tab,
        slots: ["default"],
        description: "Tab button with text or inline children.",
      },
      ContentTab: {
        props: tab,
        slots: ["default"],
        description: "Panel of blocks for the matching tab label.",
      },
      CodeBlock: {
        props: z.strictObject({
          code: z.string(),
          language: z.string().optional(),
          caption: z.string().optional(),
        }),
        description:
          "Source code with syntax highlighting and optional caption.",
      },
      Katex: {
        props: z.strictObject({ expression: z.string() }),
        description: "Display equation in KaTeX syntax without delimiters.",
      },
      Mermaid: {
        props: z.strictObject({ code: z.string() }),
        description: "Mermaid diagram source code.",
      },
      Bookmark: {
        props: z.strictObject({
          url,
          title: z.string().optional(),
          description: z.string().optional(),
          image: url.optional(),
          favicon: url.optional(),
        }),
        description: "Link preview with supplied metadata.",
      },
      BlockImage: {
        props: z.strictObject({
          ...image,
          ...dimensions,
          caption: z.string().optional(),
        }),
        description: "Zoomable image with optional caption.",
      },
      File: {
        props: z.strictObject({
          src: url,
          name: z.string().optional(),
          filesize: z.string().optional(),
        }),
        description: "Downloadable file attachment.",
      },
      Audio: {
        props: z.strictObject({
          ...media,
          artist: z.string().optional(),
          seekStep: z.number().positive().optional(),
        }),
        description: "Audio player.",
      },
      Video: {
        props: z.strictObject({
          ...media,
          ...dimensions,
          poster: url.optional(),
          muted: z.boolean().optional(),
          caption: z.string().optional(),
        }),
        description: "Video with controls and optional poster and caption.",
      },
      Html: {
        props: z
          .strictObject({
            html: z.string().optional(),
            src: url.optional(),
            title: z.string().optional(),
            height: dimensions.height,
          })
          .refine(
            ({ html, src }) => (html == null) !== (src == null),
            "Supply exactly one of html or src",
          ),
        description:
          "Sandboxed frame without scripts. Provide either html or src, never both.",
      },
      Unsupported: {
        props: z.strictObject({ details: z.string().optional() }),
        description: "Placeholder for an unsupported source block.",
      },
    },
    actions: {},
  });
}
