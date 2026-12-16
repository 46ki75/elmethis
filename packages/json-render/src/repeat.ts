import {
  getByPath,
  resolveRepeatItemStatePath,
  resolveRepeatStatePath,
  type PropResolutionContext,
  type StateModel,
  type UIElement,
} from "@json-render/core";

type Position = Required<
  Pick<PropResolutionContext, "repeatIndex" | "repeatBasePath">
>;

export type RepeatScope = Pick<
  PropResolutionContext,
  "repeatItem" | "repeatIndex" | "repeatBasePath"
> & {
  /** Locate the same row again after an asynchronous action or confirmation. */
  locateRepeat?: (state: StateModel) => Position | undefined;
};

export interface RepeatRow {
  key: unknown;
  scope: Required<RepeatScope>;
}

function position(path: string, index: number): Position {
  return {
    repeatIndex: index,
    repeatBasePath: resolveRepeatItemStatePath(path, index),
  };
}

/** Resolve keys and absolute binding paths before filtering rows for visibility. */
export function resolveRepeatRows(
  repeat: UIElement["repeat"],
  context: PropResolutionContext & RepeatScope,
): RepeatRow[] {
  if (!repeat) {
    return [];
  }
  const { statePath, key } = repeat;
  const path = resolveRepeatStatePath(statePath, context.repeatBasePath);
  if (path === undefined) {
    return [];
  }
  const items = getByPath(context.stateModel, path);
  if (!Array.isArray(items)) {
    return [];
  }
  const parent =
    typeof statePath === "string" ? undefined : context.locateRepeat;
  return items.map((item: unknown, index) => {
    const id = key ? getByPath(item, key) : undefined;
    return {
      key: id ?? index,
      scope: {
        repeatItem: item,
        ...position(path, index),
        locateRepeat(state) {
          const livePath = parent
            ? resolveRepeatStatePath(statePath, parent(state)?.repeatBasePath)
            : path;
          if (livePath === undefined) {
            return undefined;
          }
          const rows = getByPath(state, livePath);
          if (!Array.isArray(rows)) {
            return undefined;
          }
          const at =
            key && id != null
              ? rows.findIndex((row: unknown) => getByPath(row, key) === id)
              : index;
          return at < 0 || at >= rows.length
            ? undefined
            : position(livePath, at);
        },
      },
    };
  });
}
