import {
  applySpecStreamPatch,
  diffToPatches,
  getByPath,
  type JsonPatch,
  type StateModel,
  type StateStore,
} from "@json-render/core";

export interface StateOptions {
  /** A new seed object replaces local state. Defaults to spec.state. */
  state?: StateModel;
  /** An external store takes precedence over both state seeds. */
  store?: StateStore;
  onStateChange?: (snapshot: StateModel) => void;
}

// Core emits an atomic replacement even for a streamed append. Keep the
// user's rows if the compiler only added to its previously published prefix.
function rebaseArray(
  previous: StateModel,
  current: StateModel,
  patch: JsonPatch,
  items: unknown[],
) {
  const before = getByPath(previous, patch.path);
  if (
    !Array.isArray(before) ||
    before.length > items.length ||
    JSON.stringify(before) !== JSON.stringify(items.slice(0, before.length))
  ) {
    return patch;
  }
  if (before.length === items.length) {
    return undefined;
  }
  const rows = getByPath(current, patch.path);
  return Array.isArray(rows)
    ? {
        ...patch,
        value: (rows as unknown[]).concat(items.slice(before.length)),
      }
    : patch;
}

/**
 * Apply changes between two stream snapshots to edited state. Returns the
 * original current object when the stream did not change any state.
 */
export function rebaseState(
  previous: StateModel,
  incoming: StateModel,
  current: StateModel,
): StateModel {
  let next: StateModel | undefined;
  for (const change of diffToPatches(previous, incoming)) {
    const patch = Array.isArray(change.value)
      ? rebaseArray(previous, current, change, change.value)
      : change;
    if (patch) {
      next ??= structuredClone(current);
      applySpecStreamPatch(next, patch);
    }
  }
  return next ?? current;
}
