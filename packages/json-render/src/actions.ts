import {
  executeAction,
  resolveAction,
  resolveActionParam,
  type ActionBinding,
  type ActionConfirm,
  type PropResolutionContext,
  type StateStore,
} from "@json-render/core";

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
      Object.entries(value).map(([key, child]) => [key, withIds(child)]),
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
  if (action === "pushState") {
    const updates: Record<string, unknown> = {
      [path]: [...items, withIds(params.value)],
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
        items.filter((_, i) => i !== index),
      );
    }
  }
}

/** Execute event or watcher bindings in order, resolving each against live state. */
export async function dispatchActions(
  bindings: readonly ActionBinding[],
  options: ActionOptions,
  store: StateStore,
  scope: Omit<PropResolutionContext, "stateModel"> = {},
) {
  async function run(binding: ActionBinding): Promise<void> {
    // The renderer may not have committed the previous step's update yet.
    const stateModel = store.getSnapshot();
    const action = resolveAction(binding, stateModel);
    if (action.confirm && !(await options.confirm?.(action.confirm))) {
      return;
    }
    action.params = Object.fromEntries(
      Object.entries(binding.params ?? {}).map(([name, value]) => [
        name,
        resolveActionParam(value, { ...scope, stateModel }),
      ]),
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
            store.set(path, params.value);
          } else {
            updateArray(name, params, store, path);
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
      setState: (path, value) => store.set(path, value),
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
