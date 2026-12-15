import {
  getByPath,
  resolveRepeatItemStatePath,
  resolveRepeatStatePath,
  type PropResolutionContext,
  type UIElement,
} from "@json-render/core";

export type RepeatScope = Pick<
  PropResolutionContext,
  "repeatItem" | "repeatIndex" | "repeatBasePath"
>;

export interface RepeatRow {
  key: unknown;
  scope: Required<RepeatScope>;
}

/** Resolve keys and absolute binding paths before filtering rows for visibility. */
export function resolveRepeatRows(
  repeat: UIElement["repeat"],
  context: PropResolutionContext,
): RepeatRow[] {
  if (!repeat) {
    return [];
  }
  const path = resolveRepeatStatePath(repeat.statePath, context.repeatBasePath);
  if (path === undefined) {
    return [];
  }
  const items = getByPath(context.stateModel, path);
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item: unknown, index) => ({
    key: repeat.key ? (getByPath(item, repeat.key) ?? index) : index,
    scope: {
      repeatItem: item,
      repeatIndex: index,
      repeatBasePath: resolveRepeatItemStatePath(path, index),
    },
  }));
}
