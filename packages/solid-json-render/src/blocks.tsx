import { elmethisBlockCatalog } from "@elmethis/json-render";
import {
  ElmAudioPlayer,
  ElmBlockImage,
  ElmBlockQuote,
  ElmBookmark,
  ElmCallout,
  ElmCheckbox,
  ElmCodeBlock,
  ElmDivider,
  ElmFile,
  ElmHeading,
  ElmHtml,
  ElmInlineIcon,
  ElmInlineText,
  ElmKatex,
  ElmList,
  ElmNotionCallout,
  ElmParagraph,
  ElmTab,
  ElmTabList,
  ElmTabPanel,
  ElmTable,
  ElmTableBody,
  ElmTableCell,
  ElmTableHeader,
  ElmTableRow,
  ElmTabs,
  ElmToggle,
  ElmUnsupportedBlock,
} from "@elmethis/solid";
import { createContext, Errored, Show, useContext } from "solid-js";

import { defineRegistry } from "./registry.jsx";
import type { ComponentRegistry } from "./renderer.jsx";

// A partial spec may reference a tab outside its container. ElmTab and
// ElmTabPanel require an ElmTabs owner, even during streaming.
const InTabs = createContext(false);

/** Ready to pass to Renderer as its registry. Requires @elmethis/solid. */
export const elmethisBlockRegistry: ComponentRegistry = defineRegistry(
  elmethisBlockCatalog,
  {
    components: {
      Column: (ctx) => (
        <div
          style={{
            display: "flex",
            "flex-direction": "column",
            "align-items": ctx.props.align,
            "justify-content": ctx.props.justify,
            flex: String(ctx.props.widthRatio ?? 1),
            "min-width": "0",
            gap: "var(--elmethis-stack-gap)",
          }}
        >
          {ctx.children}
        </div>
      ),
      ColumnList: (ctx) => (
        <div style={{ display: "flex", gap: "1rem", "overflow-x": "auto" }}>
          {ctx.children}
        </div>
      ),
      Row: (ctx) => (
        <div
          style={{
            display: "flex",
            "flex-wrap": "wrap",
            gap: "0.5rem",
            "align-items": ctx.props.align,
            "justify-content": ctx.props.justify,
          }}
        >
          {ctx.children}
        </div>
      ),
      RichText: (ctx) => (
        <ElmInlineText
          bold={ctx.props.decoration?.includes("bold")}
          italic={ctx.props.decoration?.includes("italic")}
          underline={ctx.props.decoration?.includes("underline")}
          strikethrough={ctx.props.decoration?.includes("strikethrough")}
          code={ctx.props.decoration?.includes("code")}
          kbd={ctx.props.decoration?.includes("kbd")}
          ruby={ctx.props.ruby}
          color={ctx.props.color}
          backgroundColor={ctx.props.backgroundColor}
        >
          {ctx.props.text}
        </ElmInlineText>
      ),
      LinkText: (ctx) => (
        <ElmInlineText href={ctx.props.href} favicon={ctx.props.favicon}>
          {ctx.props.text}
        </ElmInlineText>
      ),
      Icon: (ctx) => <ElmInlineIcon {...ctx.props} />,
      Heading: (ctx) => <ElmHeading {...ctx.props}>{ctx.children}</ElmHeading>,
      Paragraph: (ctx) => (
        <ElmParagraph
          color={ctx.props.color}
          backgroundColor={ctx.props.backgroundColor}
        >
          {ctx.props.text}
          {ctx.children}
        </ElmParagraph>
      ),
      Divider: () => <ElmDivider />,
      BlockQuote: (ctx) => (
        <ElmBlockQuote cite={ctx.props.cite}>{ctx.children}</ElmBlockQuote>
      ),
      Callout: (ctx) => (
        <ElmCallout type={ctx.props.type}>{ctx.children}</ElmCallout>
      ),
      NotionCallout: (ctx) => (
        <ElmNotionCallout {...ctx.props}>{ctx.children}</ElmNotionCallout>
      ),
      List: (ctx) => (
        <ElmList listStyle={ctx.props.style}>{ctx.children}</ElmList>
      ),
      ListItem: (ctx) => (
        <li>
          {ctx.props.text}
          {ctx.children}
        </li>
      ),
      ToDo: (ctx) => (
        <div>
          <ElmCheckbox
            {...ctx.props}
            onCheckedChange={(checked) => {
              ctx.setBound("checked", checked);
              ctx.emit("change");
            }}
          />
          {ctx.children}
        </div>
      ),
      Toggle: (ctx) => (
        <ElmToggle
          summary={ctx.props.summary ?? ctx.slot("summary")}
          isOpen={ctx.props.open}
          onOpenChange={(open) => {
            ctx.setBound("open", open);
            ctx.emit("change");
          }}
        >
          {ctx.children}
        </ElmToggle>
      ),
      Table: (ctx) => (
        <ElmTable
          caption={ctx.props.caption}
          hasRowHeader={ctx.props.hasColumnHeader}
        >
          <Show when={ctx.element.slots?.header?.length}>
            <ElmTableHeader>{ctx.slot("header")}</ElmTableHeader>
          </Show>
          <ElmTableBody>{ctx.children}</ElmTableBody>
        </ElmTable>
      ),
      TableRow: (ctx) => <ElmTableRow>{ctx.children}</ElmTableRow>,
      TableCell: (ctx) => (
        <ElmTableCell {...ctx.props} columnIndex={ctx.index}>
          {ctx.children}
        </ElmTableCell>
      ),
      ContentTabs: (ctx) => (
        <ElmTabs
          value={ctx.props.value}
          defaultValue={ctx.props.defaultValue ?? "0"}
          onValueChange={(value) => {
            ctx.setBound("value", value);
            ctx.emit("change");
          }}
        >
          <InTabs value={true}>
            <ElmTabList>{ctx.slot("labels")}</ElmTabList>
            {ctx.children}
          </InTabs>
        </ElmTabs>
      ),
      ContentTabLabel: (ctx) =>
        useContext(InTabs) ? (
          <ElmTab value={ctx.props.value}>
            {ctx.props.text}
            {ctx.children}
          </ElmTab>
        ) : null,
      ContentTab: (ctx) =>
        useContext(InTabs) ? (
          <ElmTabPanel value={ctx.props.value}>
            {ctx.props.text}
            {ctx.children}
          </ElmTabPanel>
        ) : null,
      CodeBlock: (ctx) => <ElmCodeBlock {...ctx.props} />,
      Katex: (ctx) => (
        <Show when={ctx.props.expression} keyed>
          {(expression) => (
            <Errored fallback={<code>{expression}</code>}>
              <ElmKatex expression={expression} block />
            </Errored>
          )}
        </Show>
      ),
      Mermaid: (ctx) => (
        <ElmCodeBlock code={ctx.props.code} language="mermaid" />
      ),
      Bookmark: (ctx) => <ElmBookmark {...ctx.props} />,
      BlockImage: (ctx) => <ElmBlockImage {...ctx.props} />,
      File: (ctx) => <ElmFile {...ctx.props} />,
      Audio: (ctx) => <ElmAudioPlayer {...ctx.props} />,
      Video: (ctx) => (
        <figure style={{ margin: 0 }}>
          <video
            src={ctx.props.src}
            poster={ctx.props.poster}
            title={ctx.props.title}
            width={ctx.props.width}
            height={ctx.props.height}
            loop={ctx.props.loop}
            autoplay={ctx.props.autoPlay}
            muted={ctx.props.muted}
            controls
            style={{ "max-width": "100%", height: "auto" }}
          />
          <Show when={ctx.props.caption}>
            {(caption) => <figcaption>{caption()}</figcaption>}
          </Show>
        </figure>
      ),
      Html: (ctx) => (
        <ElmHtml
          src={ctx.props.src}
          html={ctx.props.html}
          title={ctx.props.title ?? "Embedded document"}
          height={ctx.props.height ?? 400}
          autoHeight={false}
          allowScripts={false}
        />
      ),
      Unsupported: (ctx) => <ElmUnsupportedBlock details={ctx.props.details} />,
    },
  },
).registry;
