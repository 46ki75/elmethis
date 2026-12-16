import {
  diffToPatches,
  getByPath,
  removeByPath,
  resolveRepeatStatePath,
  type Spec,
  type StateModel,
  type StateStore,
} from "@json-render/core";
import { immutableSetByPath } from "@json-render/core/store-utils";

export interface StateOptions {
  /** A new seed object replaces local state. Defaults to spec.state. */
  state?: StateModel;
  /** An external store takes precedence over both state seeds. */
  store?: StateStore;
  onStateChange?: (snapshot: StateModel) => void;
}

// Resolve nested $item paths once per template, not once per rendered row.
function repeatKeys(current: StateModel, spec?: Spec | null) {
  const keys = new Map<string, string>();
  // null marks an item index. Every string (including "*") is a literal
  // JSON Pointer segment and must remain distinct from a repeat scope.
  type Pattern = (string | null)[];
  type Scope = { parts: Pattern; rows: unknown[] };
  const templates: { parts: Pattern; key: string }[] = [];
  if (!spec?.elements) {
    return () => undefined;
  }
  const { elements } = spec;
  const parents = new Set<string>();
  const visited = new Map<string, number>();
  function visit(id: string, scope?: Scope) {
    if (parents.size >= 64 || parents.has(id) || !Object.hasOwn(elements, id)) {
      return;
    }
    // Shared children can have exponentially many paths. A shorter path
    // may reach further under the depth limit, so allow that revisit.
    const visitKey = JSON.stringify([id, scope?.parts]);
    const depth = visited.get(visitKey);
    if (depth !== undefined && depth <= parents.size) {
      return;
    }
    visited.set(visitKey, parents.size);
    const element = elements[id];
    const repeat = element?.repeat;
    let childScope = scope;
    if (repeat?.statePath != null) {
      const { statePath, key } = repeat;
      if (typeof statePath === "string") {
        if (key) {
          keys.set(statePath, key);
        }
        const rows = getByPath(current, statePath);
        childScope =
          Array.isArray(rows) && rows.length
            ? { parts: [...statePath.split("/"), null], rows }
            : undefined;
      } else if (scope) {
        const suffix = resolveRepeatStatePath(statePath, "") ?? "";
        const parts = [...scope.parts, ...suffix.split("/").slice(1)];
        if (key) {
          templates.push({ parts, key });
        }
        // Only actual parent rows can own a nested list to rebase. Collapse
        // empty branches to one scope, but keep looking for absolute paths.
        const rows = scope.rows.flatMap((row): unknown[] => {
          const children = getByPath(row, suffix);
          return Array.isArray(children) ? children : [];
        });
        childScope = rows.length
          ? { parts: [...parts, null], rows }
          : undefined;
      }
    }
    parents.add(id);
    for (const child of element?.children ?? []) {
      visit(child, childScope);
    }
    for (const slot of Object.values(element?.slots ?? {})) {
      for (const child of slot) {
        visit(child, scope);
      }
    }
    parents.delete(id);
  }
  visit(spec.root);
  return (path: string) => {
    // Literal indices select one list. Only a relative $item scope matches
    // multiple parents, even when nested under an absolute indexed path.
    const exact = keys.get(path);
    if (exact || !templates.length) {
      return exact;
    }
    const segments = path.split("/");
    return templates.find(
      ({ parts }) =>
        parts.length === segments.length &&
        parts.every((part, i) =>
          part === null ? /^\d+$/.test(segments[i]) : part === segments[i],
        ),
    )?.key;
  };
}

function isRecord(value: unknown): value is StateModel {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Baselines identify JSON values, not the order in which an adapter
// inserted record properties. Array order, in contrast, is significant.
function snapshotKey(value: unknown) {
  return JSON.stringify(value, (_, part: unknown) => {
    if (!isRecord(part)) {
      return part;
    }
    const keys = Object.keys(part);
    if (keys.every((key, i) => i === 0 || keys[i - 1] <= key)) {
      return part;
    }
    return Object.fromEntries(keys.sort().map((key) => [key, part[key]]));
  });
}

function indicesByKey(rows: unknown[], key: string) {
  const result = new Map<unknown, number>();
  for (const [index, row] of rows.entries()) {
    const id = getByPath(row, key);
    if (id == null || result.has(id)) {
      return undefined;
    }
    result.set(id, index);
  }
  return result;
}

// A nested list can move with its owning record, or be assigned to another
// record by reference. Only the former keeps the original stream positions.
type ListScope = (string | symbol | number)[];
const owners = new WeakMap<StateModel, symbol>();
interface Positions {
  // null marks a list created locally after a missing or cleared value.
  baseline: string | null;
  indices: number[];
}

interface ListEdits extends Positions {
  scope: ListScope;
  lineage: symbol;
  compacted?: boolean;
  recent?: { baseline: string; length: number; removed?: number }[];
  replaced?: unknown[][];
}
// An application may assign the same array to several paths or stores. Keep
// local write history with the store's immutable snapshots, not the input.
type PositionIndex = WeakMap<unknown[], ListEdits[]>;
const indexes = new WeakMap<StateModel, PositionIndex>();
const withAssignments = new WeakSet<PositionIndex>();
// Core shallow-copies the root when creating a store from a rebased result.
// Only arrays we allocated can supply default positions across that copy.
const generated = new WeakMap<unknown[], ListEdits>();
// A built-in push/remove has already recorded the exact positions of the
// array it is about to assign. Reassigning it later is a different write.
type PreparedLists = WeakMap<unknown[], "replace" | "splice">;
const prepared = new WeakMap<StateModel, PreparedLists>();

// A no-op must return the original root, so it cannot detach assigned lists.
// A shallow copy retains top-level references. Only inherit an unambiguous
// index; a conflicting write forks it in carryStreamPositions.
const shallowIndexes = new WeakMap<object, PositionIndex | null>();

function indexFor(state: StateModel): PositionIndex {
  const known = indexes.get(state);
  if (known) {
    return known;
  }
  let source: PositionIndex | undefined;
  for (const value of Object.values(state)) {
    if (value !== null && typeof value === "object") {
      const candidate = shallowIndexes.get(value);
      if (candidate && source && candidate !== source) {
        source = undefined;
        break;
      }
      source ??= candidate ?? undefined;
    }
  }
  const index = source ?? new WeakMap<unknown[], ListEdits[]>();
  indexes.set(state, index);
  return index;
}

// The active stream always has a cumulative map. A store reused across a
// restart can also recognize recent detached seeds without retaining an
// unbounded undo log or guessing which edited values identify a row.
const recentSeedLimit = 16;

function ownerFor(record: StateModel) {
  const owner = owners.get(record) ?? Symbol();
  owners.set(record, owner);
  return owner;
}

function listScope(state: StateModel, path: string): ListScope {
  const scope: ListScope = [];
  let parent: unknown = state;
  for (const part of path.split("/").slice(1)) {
    const child = getByPath(parent, `/${part}`);
    if (!Array.isArray(parent)) {
      // Keep literal property names even when two paths share a record.
      scope.push(part);
    } else if (isRecord(child)) {
      scope.push(ownerFor(child));
    } else {
      // Matrix rows have no record owner. Use the original stream position.
      const index = Number(part);
      scope.push(
        positionsFor(indexFor(state), parent, scope)?.indices[index] ?? index,
      );
    }
    parent = child;
  }
  return scope;
}

function carryOwner(before: StateModel, after: StateModel) {
  const owner = owners.get(before);
  if (owner && !owners.has(after)) {
    owners.set(after, owner);
  }
}

function positionsFor(
  index: PositionIndex,
  rows: unknown[],
  scope: ListScope,
  ownOnly = false,
) {
  const matches = (entry: ListEdits) =>
    entry.scope.length === scope.length &&
    scope.every((part, i) => part === entry.scope[i]);
  const local = index.get(rows)?.find(matches);
  if (local || ownOnly) {
    return local;
  }
  const original = generated.get(rows);
  return original && matches(original) ? original : undefined;
}

function rememberPositions(
  index: PositionIndex,
  rows: unknown[],
  edits: ListEdits,
) {
  if (generated.get(rows) !== edits) {
    withAssignments.add(index);
  }
  const entries = index.get(rows);
  if (!entries) {
    index.set(rows, [edits]);
  } else if (!positionsFor(index, rows, edits.scope, true)) {
    entries.push(edits);
  }
}

// Reusing an older array at the same path must not mutate that snapshot's
// history. Fork only on this collision, keeping reachable list metadata.
function forkIndex(state: StateModel, index: PositionIndex) {
  const fork: PositionIndex = new WeakMap();
  const seen = new WeakSet<object>();
  function visit(value: unknown) {
    if (!value || typeof value !== "object" || seen.has(value)) {
      return;
    }
    seen.add(value);
    if (Array.isArray(value)) {
      const entries = index.get(value);
      if (entries) {
        fork.set(value, entries.slice());
        for (const entry of entries) {
          entry.replaced?.forEach(visit);
        }
      }
    }
    Object.values(value).forEach(visit);
  }
  visit(state);
  if (withAssignments.has(index)) {
    withAssignments.add(fork);
  }
  return fork;
}

function pointerField(key: string) {
  return key.replaceAll("~", "~0").replaceAll("/", "~1");
}

// If no changed scalar could be a key that moved between rows, carry the
// nested lists' cumulative maps directly. Keeping another deferred snapshot
// per edit would grow forever.
function copiesChildLists(items: unknown[], next: unknown[]) {
  const shared = Math.min(items.length, next.length);
  const removed = new Set<unknown>();
  const added = new Set<unknown>();
  function hasList(value: unknown): boolean {
    return (
      Array.isArray(value) ||
      (isRecord(value) && Object.values(value).some(hasList))
    );
  }
  function copied(old: unknown, value: unknown): boolean {
    if (old === value) {
      return true;
    }
    if (Array.isArray(old) || Array.isArray(value)) {
      if (!Array.isArray(old) || !Array.isArray(value)) {
        return false;
      }
      // A leaf list can grow or shrink without moving a descendant's
      // history. Deeper lists must also rule out keys moving into the tail.
      const length = Math.min(old.length, value.length);
      for (let i = 0; i < length; i++) {
        if (!copied(old[i], value[i])) {
          return false;
        }
      }
      return (
        old.length === value.length ||
        (!old.some(hasList) && !value.some(hasList))
      );
    }
    if (isRecord(old) && isRecord(value)) {
      const fields = new Set([...Object.keys(old), ...Object.keys(value)]);
      for (const field of fields) {
        if (!copied(old[field], value[field])) {
          return false;
        }
      }
      return true;
    }
    if (isRecord(old) || isRecord(value)) {
      return false;
    }
    removed.add(old);
    added.add(value);
    return true;
  }
  for (let i = 0; i < shared; i++) {
    if (!copied(items[i], next[i])) {
      return false;
    }
  }
  // Tail insertions and deletions are safe unless a changed key moved
  // between the shared prefix and the tail.
  function containsKey(value: unknown, keys: Set<unknown>): boolean {
    if (value && typeof value === "object") {
      return Object.values(value).some((part) => containsKey(part, keys));
    }
    return value != null && keys.has(value);
  }
  return (
    ![...added].some((value) => value != null && removed.has(value)) &&
    !next.slice(shared).some((row) => containsKey(row, removed)) &&
    !items.slice(shared).some((row) => containsKey(row, added))
  );
}

// Only descend through copied child lists. A reorder needs the repeat key
// supplied by the spec at rebase time.
function carryCopy(
  writable: (rows: unknown[], scope: ListScope) => PositionIndex,
  old: unknown,
  copy: unknown,
  scope: ListScope,
  aligned = false,
): void {
  if (old === copy) {
    return;
  }
  if (isRecord(copy)) {
    if (isRecord(old)) {
      carryOwner(old, copy);
    }
    for (const key of Object.keys(copy)) {
      carryCopy(
        writable,
        isRecord(old) ? old[key] : undefined,
        copy[key],
        [...scope, pointerField(key)],
        aligned,
      );
    }
  } else if (Array.isArray(copy)) {
    const index = writable(copy, scope);
    if (!Array.isArray(old)) {
      return;
    }
    const baseline = snapshotKey(old);
    const identical = baseline === snapshotKey(copy);
    if (!aligned && !identical && !copiesChildLists(old, copy)) {
      return;
    }
    const prior = positionsFor(index, old, scope);
    if (identical && prior) {
      rememberPositions(index, copy, prior);
    } else if (aligned && !identical) {
      // Compose a whole-parent replacement with any prior child removals.
      // Truncation retires positions; growth never restores them.
      const edits = prior ?? {
        scope,
        baseline,
        indices: old.map((_, i) => i),
        lineage: Symbol(),
      };
      rememberPositions(index, copy, {
        ...edits,
        indices: edits.indices.slice(0, copy.length),
        compacted: prior?.compacted || copy.length < old.length,
      });
    }
    const shared = Math.min(old.length, copy.length);
    for (let i = 0; i < shared; i++) {
      const row: unknown = old[i];
      const owner = isRecord(row) ? ownerFor(row) : (prior?.indices[i] ?? i);
      carryCopy(writable, row, copy[i], [...scope, owner], true);
    }
  }
}

/**
 * Preserve stream positions on arrays cloned along an immutable write path.
 * Defer matching descendants when a replacement may have reordered parents.
 */
export function carryStreamPositions(
  before: StateModel,
  after: StateModel,
  path: string,
): void {
  if (before === after) {
    return;
  }
  const source = indexFor(before);
  let index = indexes.get(after) ?? source;
  function writable(rows: unknown[], scope: ListScope) {
    if (indexes.has(after) || prepared.get(before)?.has(rows)) {
      return index;
    }
    const stale = positionsFor(index, rows, scope, true);
    if (stale) {
      if (index === source) {
        index = forkIndex(before, source);
      }
      const retained = index.get(rows)?.filter((entry) => entry !== stale);
      if (retained) {
        index.set(rows, retained);
      }
    }
    return index;
  }
  const target = getByPath(after, path);
  // Push/remove already preserve each surviving row by reference. Matching
  // shifted positions again could copy a removed parent's child history.
  if (
    isRecord(target) ||
    (Array.isArray(target) && prepared.get(before)?.get(target) !== "splice")
  ) {
    carryCopy(
      writable,
      getByPath(before, path),
      target,
      listScope(before, path),
    );
  }
  indexes.set(after, index);
  function carryList(prefix: string) {
    const old = getByPath(before, prefix);
    const next = getByPath(after, prefix);
    if (
      old !== next &&
      Array.isArray(next) &&
      !positionsFor(index, next, listScope(before, prefix), true)
    ) {
      withStreamPositions(
        before,
        prefix,
        Array.isArray(old) ? old : [],
        next,
        undefined,
        prefix === path || prefix.startsWith(`${path}/`),
        index,
      );
    }
  }
  // A newly created record can initialize lists at any depth. Walk fields
  // but stop at arrays: descendants of those arrays have no prior owner.
  function carryFields(prefix: string, old: unknown, next: StateModel) {
    for (const [key, child] of Object.entries(next)) {
      const previous = isRecord(old) ? old[key] : undefined;
      if (child === previous) {
        continue;
      }
      const pointer = `${prefix}/${pointerField(key)}`;
      if (Array.isArray(child)) {
        carryList(pointer);
      } else if (isRecord(child)) {
        carryFields(pointer, previous, child);
      }
    }
  }
  // Resolve the inner list first: listScope may assign an owner token that
  // must then follow the enclosing record into its immutable copy.
  for (let end = path.length; end > 0; end = path.lastIndexOf("/", end - 1)) {
    const prefix = path.slice(0, end);
    const old = getByPath(before, prefix);
    const next = getByPath(after, prefix);
    if (isRecord(next)) {
      if (end === path.length) {
        carryFields(prefix, old, next);
      }
      if (isRecord(old)) {
        carryOwner(old, next);
      }
    } else if (Array.isArray(next)) {
      carryList(prefix);
    }
  }
}

// Untracked replacements can only shorten the surviving prefix. If a
// previous layout already imposed that limit, replaying it is redundant.
function addsListEdits(
  index: PositionIndex,
  items: unknown[],
  source: unknown[],
) {
  const lengths = new Set<number>();
  const outgoing = new Set<unknown>();
  const incoming = new Set<unknown>();
  function hasEdits(value: unknown, previous: unknown): boolean {
    if (Array.isArray(value)) {
      lengths.add(value.length);
      const old = Array.isArray(previous) ? previous : [];
      const earlier = index.get(old);
      // A list supplied inside a whole-parent replacement may never have
      // received a direct write. Keep truncations even without metadata.
      if (!Array.isArray(previous) || value.length < old.length) {
        return true;
      }
      if (
        index
          .get(value)
          ?.some(
            (edits) =>
              !earlier?.includes(edits) &&
              generated.get(old) !== edits &&
              (edits.replaced?.length ||
                edits.compacted ||
                edits.indices.length !== value.length ||
                edits.indices.some((at, i) => at !== i)),
          )
      ) {
        return true;
      }
      return value.some((entry, i) => hasEdits(entry, old[i]));
    }
    if (Array.isArray(previous)) {
      return true;
    }
    if (isRecord(value) || isRecord(previous)) {
      const current = isRecord(value) ? value : {};
      const old = isRecord(previous) ? previous : {};
      // A moved parent may omit a list at its old position altogether.
      const fields = new Set([...Object.keys(current), ...Object.keys(old)]);
      for (const field of fields) {
        if (hasEdits(current[field], old[field])) {
          return true;
        }
      }
      return false;
    }
    if (previous !== value) {
      outgoing.add(previous);
      incoming.add(value);
    }
    return false;
  }
  if (items.some((row, i) => hasEdits(row, source[i]))) {
    return true;
  }
  // A parent move can hide a truncation if two lists swap lengths. Keep
  // the snapshot if a potential key moved; only the spec can match rows.
  return (
    (lengths.size > 0 && items.length !== source.length) ||
    (lengths.size > 1 && [...incoming].some((value) => outgoing.has(value)))
  );
}

// Only nested lists need deferred matching, since their parent's key is
// supplied at rebase time. Never link a snapshot to its own predecessor.
function replacementSources(
  index: PositionIndex,
  scope: ListScope,
  items: unknown[],
  prior: ReturnType<typeof positionsFor>,
) {
  const pending = prior?.replaced ?? [];
  const covered = pending.some((source) => {
    // The same visible slot can refer to a different parent after a removal.
    // Compare layouts only when the parent positions agree.
    const previous = generated.get(source)?.indices;
    const current = prior?.indices;
    const length = current?.length ?? items.length;
    if (length !== (previous?.length ?? source.length)) {
      return false;
    }
    for (let i = 0; i < length; i++) {
      if ((current?.[i] ?? i) !== (previous?.[i] ?? i)) {
        return false;
      }
    }
    if (items.length > source.length) {
      // Pure insertions leave all previous keyed rows intact. Positional
      // repeats only need the prefix still mapped to the original stream.
      const retained: unknown[] = [];
      for (const row of items) {
        if (retained.length === source.length) {
          break;
        }
        const expected = source[retained.length];
        if (row === expected || snapshotKey(row) === snapshotKey(expected)) {
          retained.push(row);
        }
      }
      return (
        retained.length === source.length &&
        !addsListEdits(index, retained, source) &&
        !addsListEdits(index, items.slice(0, length), source.slice(0, length))
      );
    }
    return !addsListEdits(index, items, source);
  });
  if (covered) {
    return pending;
  }
  const snapshot = items.slice();
  if (prior) {
    generated.set(snapshot, {
      ...prior,
      replaced: undefined,
      recent: undefined,
    });
  }
  // The live tree will no longer contain this snapshot. Detach assigned
  // descendants now so a shallow store copy can still recover their edits.
  return [
    ...pending,
    withAssignments.has(index)
      ? detachAssignments(snapshot, index, scope)
      : snapshot,
  ];
}

/** Carry stream indices through the immutable pushState and removeState operations. */
export function withStreamPositions(
  state: StateModel,
  path: string,
  items: unknown[],
  next: unknown[],
  removed?: number,
  replacement = false,
  destination?: PositionIndex,
) {
  const index = indexFor(state);
  const scope = listScope(state, path);
  const prior = positionsFor(index, items, scope);
  function surviving(indices: number[]) {
    return removed === undefined
      ? indices.slice(0, next.length)
      : indices.filter((_, i) => i !== removed);
  }
  const baseline = prior
    ? prior.baseline
    : Array.isArray(getByPath(state, path))
      ? snapshotKey(items)
      : null;
  const indices = prior?.indices ?? items.map((_, i) => i);
  const recent = prior?.recent?.slice(1 - recentSeedLimit) ?? [];
  if (prior) {
    recent.push({
      baseline: snapshotKey(items),
      length: next.length,
      removed,
    });
  }
  const edits: ListEdits = {
    scope,
    baseline,
    lineage: prior?.lineage ?? Symbol(),
    compacted: prior?.compacted || next.length < items.length,
    recent,
    // Repeat keys are supplied only at rebase time. Retain the previous
    // rows for a whole-list replacement, not for ordinary field edits.
    replaced:
      replacement &&
      (prior?.replaced ||
        items.some((item) => isRecord(item) || Array.isArray(item))) &&
      !copiesChildLists(items, next)
        ? replacementSources(index, scope, items, prior)
        : prior?.replaced,
    indices: surviving(indices),
  };
  if (!replacement || !destination) {
    generated.set(next, edits);
  }
  rememberPositions(destination ?? index, next, edits);
  if (!destination) {
    const arrays: PreparedLists = prepared.get(state) ?? new WeakMap();
    arrays.set(next, replacement ? "replace" : "splice");
    prepared.set(state, arrays);
  }
  return next;
}

/** Own list replacements made by setState, just like pushState and removeState.
 * A no-op rebase must return the original snapshot, so its lists must already
 * carry their positions before a core store shallow-copies the root. */
export function prepareAssignment(
  state: StateModel,
  path: string,
  value: unknown,
): unknown {
  function prepare(old: unknown, next: unknown, pointer: string): unknown {
    if (old === next) {
      return next;
    }
    if (Array.isArray(next)) {
      return withStreamPositions(
        state,
        pointer,
        Array.isArray(old) ? old : [],
        next.slice(),
        undefined,
        true,
      );
    }
    if (!isRecord(next)) {
      return next;
    }
    const record = isRecord(old) ? old : {};
    let result = next;
    for (const [field, child] of Object.entries(next)) {
      const assigned = prepare(
        record[field],
        child,
        `${pointer}/${pointerField(field)}`,
      );
      if (assigned !== child) {
        if (result === next) {
          result = { ...next };
        }
        result[field] = assigned;
      }
    }
    return result;
  }
  return prepare(getByPath(state, path), value, path);
}

// Match the entire seed, never individual row values. Replay only changes to
// positions: edits leave them intact and appends have no stream index.
function restartedPositions(
  baseline: string,
  before: unknown[],
  recent: NonNullable<ListEdits["recent"]>,
) {
  const start = recent.findIndex((step) => step.baseline === baseline);
  if (start < 0) {
    return undefined;
  }
  const positions = before.map((_, i) => i);
  for (const { length, removed } of recent.slice(start)) {
    if (removed !== undefined) {
      positions.splice(removed, 1);
    }
    positions.length = Math.min(positions.length, length);
  }
  return positions;
}

// createStateStore shallow-copies its input, losing its root-specific index.
// Give externally supplied lists their own identity in the result rather than
// installing one store's positions on an array shared with other stores.
function detachAssignments<T extends StateModel | unknown[]>(
  state: T,
  index: PositionIndex,
  base: ListScope = [],
): T {
  function visit(value: unknown, scope: ListScope): unknown {
    if (isRecord(value)) {
      let result = value;
      for (const [key, child] of Object.entries(value)) {
        if (child === null || typeof child !== "object") {
          continue;
        }
        const next = visit(child, [...scope, pointerField(key)]);
        if (next !== child) {
          if (result === value) {
            result = { ...value };
            carryOwner(value, result);
          }
          result[key] = next;
        }
      }
      return result;
    }
    if (!Array.isArray(value)) {
      return value;
    }
    const edits = positionsFor(index, value, scope);
    let result: unknown[] =
      edits && edits !== generated.get(value) ? value.slice() : value;
    for (const [i, row] of value.entries()) {
      const owner = isRecord(row) ? owners.get(row) : (edits?.indices[i] ?? i);
      if (owner === undefined || row === null || typeof row !== "object") {
        continue;
      }
      const next = visit(row, [...scope, owner]);
      if (next !== row) {
        if (result === value) {
          result = value.slice();
        }
        result[i] = next;
      }
    }
    if (result !== value && edits) {
      generated.set(result, edits);
    }
    return result;
  }
  return visit(state, base) as T;
}

/**
 * Apply streamed changes to edited state. Pass the spec to match repeated rows
 * by their declared keys, including nested repeats. Unkeyed rows use position.
 * Returns the original current object when the stream did not change any state.
 */
export function rebaseState(
  previous: StateModel,
  incoming: StateModel,
  current: StateModel,
  spec?: Spec | null,
): StateModel {
  let keyFor: ReturnType<typeof repeatKeys> | undefined;
  const positionIndex = indexFor(current);
  // Historical lists may be aliased. Look up edits in the original owner's
  // scope even when a later parent replacement changed the local owner.
  type Original<T> = { value: T; scope: ListScope };
  function childOf(
    source: Original<unknown[]>,
    index: number | undefined,
  ): Original<unknown> {
    if (index === undefined) {
      return { value: undefined, scope: source.scope };
    }
    const value = source.value[index];
    const owner = isRecord(value)
      ? ownerFor(value)
      : (positionsFor(positionIndex, source.value, source.scope)?.indices[
          index
        ] ?? index);
    return { value, scope: [...source.scope, owner] };
  }

  // Core emits one replacement for the entire array, even for a field edit.
  function rebaseArray(
    before: unknown[],
    items: unknown[],
    rows: unknown[],
    path: string,
    replaced: Original<unknown[]>[] = [],
  ) {
    const baseline = snapshotKey(before);
    const incomingBaseline = snapshotKey(items);
    if (!replaced.length && baseline === incomingBaseline) {
      return rows;
    }
    const key = (keyFor ??= repeatKeys(current, spec))(path);
    const scope = listScope(current, path);
    const tracking = positionsFor(positionIndex, rows, scope);
    // Each ancestor replacement can capture its own pending list edits.
    // Fold those snapshots in order, before the parent that captured them.
    const sources: Original<unknown[]>[] = [];
    for (const source of replaced) {
      if (source.value !== rows) {
        const history = positionsFor(positionIndex, source.value, source.scope);
        for (const value of history?.replaced ?? []) {
          sources.push({ value, scope: source.scope });
        }
        sources.push(source);
      }
    }
    // Nested baselines can include parent edits absent from the stream. Only
    // require an exact seed match when there is no ancestor history.
    if (
      tracking?.replaced &&
      (replaced.length || tracking.baseline === baseline)
    ) {
      for (const value of tracking.replaced) {
        sources.push({ value, scope });
      }
    }
    function merge(
      old: unknown,
      item: unknown,
      local: unknown,
      index: number,
      originals: Original<unknown>[],
    ): unknown {
      if (old === item && !originals.length) {
        return local;
      }
      if (Array.isArray(old) && Array.isArray(item) && Array.isArray(local)) {
        return rebaseArray(
          old,
          item,
          local,
          `${path}/${index}`,
          originals.map(({ value, scope }) => ({
            value: Array.isArray(value) ? value : [],
            scope,
          })),
        );
      }
      if (isRecord(old) && isRecord(item)) {
        // A removal alone cannot recreate a locally cleared row. If other
        // fields changed, apply only those writes just as for a nested record.
        const target = isRecord(local) ? local : {};
        const merged = rebase(
          old,
          item,
          target,
          `${path}/${index}`,
          originals.map(({ value, scope }) => ({
            value: isRecord(value) ? value : {},
            scope,
          })),
        );
        return merged === target ? local : merged;
      }
      // Detached stream snapshots do not preserve object identity, even for
      // unchanged rows that the user has locally cleared or replaced.
      return snapshotKey(old) === snapshotKey(item) ? local : item;
    }
    if (key) {
      const base = indicesByKey(before, key);
      const edited = indicesByKey(rows, key);
      const updated = indicesByKey(items, key);
      const origins = sources.map((source) => ({
        source,
        indices: indicesByKey(source.value, key),
      }));
      if (!base || !edited || !updated) {
        // A partial or ambiguous key must not move an edit to another row.
        return items;
      }
      // Only a change in relative order among surviving keys is a move.
      // Insertions and deletions alone must not undo a local reorder.
      const merged = new Map<unknown, unknown>();
      let last = -1;
      let moved = false;
      for (const [id, index] of updated) {
        const old = base.get(id);
        const local = edited.get(id);
        if (old !== undefined && local !== undefined) {
          moved ||= old < last;
          last = old;
          // Nested lists still belong to the pre-move local path.
          const originals = origins.map(({ source, indices }) =>
            childOf(source, indices?.get(id)),
          );
          merged.set(
            id,
            merge(before[old], items[index], rows[local], local, originals),
          );
        }
      }
      const local = [...edited].filter(
        ([id]) => merged.has(id) || (!base.has(id) && !updated.has(id)),
      );
      const result: unknown[] = [];
      let cursor = 0;
      for (const [id, index] of updated) {
        if (!base.has(id)) {
          result.push(items[index]);
        } else if (merged.has(id)) {
          // Keep local additions between their neighboring row slots.
          while (cursor < local.length && !merged.has(local[cursor][0])) {
            result.push(rows[local[cursor][1]]);
            cursor++;
          }
          result.push(merged.get(moved ? id : local[cursor][0]));
          cursor++;
        }
      }
      for (; cursor < local.length; cursor++) {
        result.push(rows[local[cursor][1]]);
      }
      generated.set(result, {
        scope,
        baseline: incomingBaseline,
        lineage: Symbol(),
        // A later patch may drop the repeat key. Retain the source slot for
        // each surviving row; local insertions have no source slot.
        indices: result.map((row) => updated.get(getByPath(row, key)) ?? -1),
      });
      return result;
    }
    // An edit after a detached copy addresses the compacted list. Compose
    // those indices with the matched parent's original stream positions.
    let prior: number[] | undefined;
    if (replaced.length) {
      // Identical values need not describe the same sequence of edits. Fold
      // each independent sequence once, keeping its latest cumulative map.
      const edits = new Map<symbol, number[] | number>();
      for (const source of [...replaced, { value: rows, scope }]) {
        const step = positionsFor(positionIndex, source.value, source.scope);
        // Without a direct list edit, only the shared prefix survives.
        edits.set(
          step?.lineage ?? Symbol(),
          step?.indices ?? source.value.length,
        );
      }
      prior = before.map((_, i) => i);
      for (const step of edits.values()) {
        const indices: number[] = prior;
        prior =
          typeof step === "number"
            ? indices.slice(0, step)
            : step
                .filter((i) => i < indices.length)
                .map((i) => (i < 0 ? -1 : indices[i]));
      }
    } else if (
      tracking &&
      (tracking.baseline === baseline || tracking.baseline === null)
    ) {
      // A locally initialized list has no surviving stream positions, even
      // if an intermediate edit happened to recreate the previous values.
      prior = tracking.indices;
    } else if (tracking?.recent) {
      prior = restartedPositions(baseline, before, tracking.recent);
    }
    const shared = prior?.length ?? Math.min(before.length, rows.length);
    const positions: number[] = [];
    const result: unknown[] = [];
    // A parent snapshot can already be compacted at the time of replacement.
    const origins = sources.map((source) => {
      const history = positionsFor(positionIndex, source.value, source.scope);
      const indices =
        history && new Map(history.indices.map((at, i) => [at, i]));
      return { source, indices };
    });
    for (let i = 0; i < shared; i++) {
      const at = prior?.[i] ?? i;
      if (at < 0) {
        positions.push(at);
        result.push(rows[i]);
      } else if (at < items.length) {
        positions.push(at);
        const originals = origins.map(({ source, indices }) =>
          childOf(source, indices ? indices.get(at) : at),
        );
        result.push(merge(before[at], items[at], rows[i], i, originals));
      }
    }
    // Streamed appends retain their source indices even after a local removal.
    for (let i = before.length; i < items.length; i++) {
      positions.push(i);
      result.push(items[i]);
    }
    const combined = result.concat(rows.slice(shared));
    // Even a dense list can contain local edits. A later removal must use
    // this stream baseline rather than reconstructing it from those edits.
    generated.set(combined, {
      scope,
      baseline: incomingBaseline,
      lineage: Symbol(),
      indices: positions,
    });
    return combined;
  }

  // The core diff skips equal arrays. When a parent was detached we need to
  // visit even those lists once to fold their pending positions into the new
  // baseline. Otherwise a later patch could reuse an already consumed removal.
  function includeLists(before: StateModel, after: StateModel): StateModel {
    const input = { ...before };
    for (const [key, value] of Object.entries(after)) {
      const old = before[key];
      if (Array.isArray(old) && Array.isArray(value)) {
        input[key] = undefined;
      } else if (isRecord(old) && isRecord(value)) {
        input[key] = includeLists(old, value);
      }
    }
    return input;
  }

  function rebase(
    before: StateModel,
    after: StateModel,
    local: StateModel,
    base: string,
    originals: Original<StateModel>[] = [],
  ) {
    let next = local;
    const input = originals.length ? includeLists(before, after) : before;
    for (const change of diffToPatches(input, after)) {
      if (change.path.split("/").includes("__proto__")) {
        continue;
      }
      // Creating a path just to remove it would undo a local parent clear.
      if (
        change.op === "remove" &&
        getByPath(next, change.path) === undefined
      ) {
        continue;
      }
      if (Array.isArray(change.value)) {
        const old = getByPath(before, change.path);
        const rows = getByPath(local, change.path);
        if (
          Array.isArray(old) &&
          !Array.isArray(rows) &&
          snapshotKey(old) === snapshotKey(change.value)
        ) {
          // includeLists also visits unchanged lists. A local clear has no
          // positions to reconcile and must not resurrect the old value.
          continue;
        }
        if (Array.isArray(rows)) {
          const replaced = originals.map((source) => {
            const value = getByPath(source.value, change.path);
            const scope = [...source.scope, ...change.path.split("/").slice(1)];
            // A missing or cleared list has no surviving prefix. Dropping
            // that step would give a later local addition a stream position.
            return { value: Array.isArray(value) ? value : [], scope };
          });
          change.value = rebaseArray(
            Array.isArray(old) ? old : [],
            change.value,
            rows,
            base + change.path,
            replaced,
          );
          if (change.value === rows) {
            continue;
          }
        }
      }
      // Copy only the changed path so unaffected arrays keep their positions.
      next = immutableSetByPath(next, change.path, change.value);
      if (change.op === "remove") {
        removeByPath(next, change.path);
      }
    }
    carryOwner(local, next);
    return next;
  }
  const result = rebase(previous, incoming, current, "");
  if (withAssignments.has(positionIndex)) {
    if (result !== current) {
      const snapshot = detachAssignments(result, positionIndex);
      indexes.set(snapshot, positionIndex);
      return snapshot;
    }
    for (const value of Object.values(current)) {
      if (value !== null && typeof value === "object") {
        const known = shallowIndexes.get(value);
        shallowIndexes.set(
          value,
          known === undefined || known === positionIndex ? positionIndex : null,
        );
      }
    }
  }
  indexes.set(result, positionIndex);
  return result;
}
