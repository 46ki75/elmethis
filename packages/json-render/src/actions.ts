import {
  conditionUsesItemScope,
  executeAction,
  getByPath,
  resolveAction,
  resolveActionParam,
  type ActionBinding,
  type ActionConfirm,
  type PropResolutionContext,
  type StateStore,
} from "@json-render/core";

import type { RepeatScope } from "./repeat";
import {
  carryStreamPositions,
  prepareAssignment,
  withStreamPositions,
} from "./state";

export type ActionHandler<P = Record<string, unknown>> = (
  params: P,
  store: StateStore,
) => unknown;

export interface ActionOptions {
  handlers?: Record<string, ActionHandler>;
  /** Handles actions not implemented by a registered handler or built-in. */
  onAction?: (name: string, params: Record<string, unknown>) => unknown;
  /** Without an explicit approval callback, actions requesting confirmation are skipped. */
  confirm?: (request: ActionConfirm) => boolean | Promise<boolean>;
  navigate?: (path: string) => void;
  onError?: (error: unknown) => void;
}

function withIds(value: unknown): unknown {
  if (value === "$id") {
    return crypto.randomUUID();
  }
  if (Array.isArray(value)) {
    return value.map(withIds);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, child]) => {
        // Directive names and paths are operands, not output placeholders.
        const operand =
          key.startsWith("$") && key !== "$then" && key !== "$else";
        return [key, operand ? child : withIds(child)];
      }),
    );
  }
  return value;
}

function updateArray(
  action: string,
  params: Record<string, unknown>,
  store: StateStore,
  path: string,
) {
  const value = store.get(path) ?? [];
  if (!Array.isArray(value)) {
    throw new Error(`Expected an array at ${path}`);
  }
  const items: unknown[] = value;
  const snapshot = store.getSnapshot();
  if (action === "pushState") {
    const updates: Record<string, unknown> = {
      [path]: withStreamPositions(snapshot, path, items, [
        ...items,
        params.value,
      ]),
    };
    if (typeof params.clearStatePath === "string" && params.clearStatePath) {
      updates[params.clearStatePath] = "";
    }
    store.update(updates);
  } else {
    const index = params.index;
    if (
      typeof index === "number" &&
      Number.isInteger(index) &&
      index >= 0 &&
      index < items.length
    ) {
      store.set(
        path,
        withStreamPositions(
          snapshot,
          path,
          items,
          items.filter((_, i) => i !== index),
          index,
        ),
      );
    }
  }
}

/** Execute event or watcher bindings in order, resolving each against live state. */
export async function dispatchActions(
  bindings: readonly ActionBinding[],
  options: ActionOptions,
  store: StateStore,
  scope: Omit<PropResolutionContext, "stateModel"> & RepeatScope = {},
) {
  function setState(path: string, value: unknown) {
    const before = store.getSnapshot();
    store.set(path, prepareAssignment(before, path, value));
    carryStreamPositions(before, store.getSnapshot(), path);
  }
  async function run(binding: ActionBinding): Promise<void> {
    // The renderer may not have committed the previous step's update yet.
    const action = resolveAction(binding, store.getSnapshot());
    if (action.confirm && !(await options.confirm?.(action.confirm))) {
      return;
    }
    const stateModel = store.getSnapshot();
    const position = scope.locateRepeat?.(stateModel);
    const removed = scope.locateRepeat && !position;
    // A previous step can delete its own row. Skip only expressions that
    // require it; independent follow-up actions still run in order.
    if (
      removed &&
      conditionUsesItemScope(
        { $value: Object.values(binding.params ?? {}) },
        scope.directives,
      )
    ) {
      return;
    }
    const context: PropResolutionContext = removed
      ? { functions: scope.functions, directives: scope.directives, stateModel }
      : { ...scope, ...position, stateModel };
    if (context.repeatBasePath != null) {
      context.repeatItem = getByPath(stateModel, context.repeatBasePath);
    }
    action.params = Object.fromEntries(
      Object.entries(binding.params ?? {}).map(([name, value]) => {
        // Expand template placeholders before expressions can inject user data.
        const template =
          binding.action === "pushState" && name === "value"
            ? withIds(value)
            : value;
        return [name, resolveActionParam(template, context)];
      }),
    );
    const name = action.action;
    await executeAction({
      action,
      handler(params) {
        if (
          name === "setState" ||
          name === "pushState" ||
          name === "removeState"
        ) {
          const path = params.statePath;
          if (typeof path !== "string" || !path.startsWith("/")) {
            throw new Error(`Invalid statePath for ${name}`);
          }
          if (name === "setState") {
            setState(path, params.value);
          } else {
            const before = store.getSnapshot();
            updateArray(name, params, store, path);
            carryStreamPositions(before, store.getSnapshot(), path);
            if (
              name === "pushState" &&
              typeof params.clearStatePath === "string"
            ) {
              carryStreamPositions(
                before,
                store.getSnapshot(),
                params.clearStatePath,
              );
            }
          }
          return undefined;
        }
        if (options.handlers && Object.hasOwn(options.handlers, name)) {
          return options.handlers[name](params, store);
        }
        if (options.onAction) {
          return options.onAction(name, params);
        }
        throw new Error(`Unknown action: ${name}`);
      },
      setState,
      navigate: options.navigate,
      executeAction: run,
    });
  }
  try {
    for (const binding of bindings) {
      await run(binding);
    }
  } catch (error) {
    if (!options.onError) {
      throw error;
    }
    options.onError(error);
  }
}
