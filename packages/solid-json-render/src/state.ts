import {
  carryStreamPositions,
  rebaseState,
  type StateOptions,
} from "@elmethis/json-render";
import {
  getByPath,
  type Spec,
  type StateModel,
  type StateStore,
} from "@json-render/core";
import { immutableSetByPath } from "@json-render/core/store-utils";
import { isServer } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createProjection,
  createSignal,
  isHydrating,
  onSettled,
  snapshot,
} from "solid-js";

interface LocalModel {
  seed?: StateModel;
  previous: StateModel;
  store: StateStore;
  replace: (next: StateModel) => void;
  notify: (skip?: () => void) => void;
}

// Keep the same store for in-flight handlers until a new document replaces it.
function createLocalModel(
  seed: StateModel | undefined,
  previous: StateModel,
): LocalModel {
  let current = previous;
  const listeners = new Set<() => void>();
  function notify(skip?: () => void) {
    for (const listener of listeners) {
      if (listener !== skip) {
        listener();
      }
    }
  }
  function update(updates: Record<string, unknown>) {
    let next = current;
    for (const [path, value] of Object.entries(updates)) {
      if (getByPath(next, path) !== value) {
        const before = next;
        next = immutableSetByPath(before, path, value);
        carryStreamPositions(before, next, path);
      }
    }
    if (next !== current) {
      current = next;
      notify();
    }
  }
  const store: StateStore = {
    get: (path) => getByPath(current, path),
    set: (path, value) => update({ [path]: value }),
    update,
    getSnapshot: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return {
    seed,
    previous,
    store,
    notify,
    replace(next) {
      current = next;
    },
  };
}

export function createRendererState(
  options: StateOptions & { spec: Spec | null },
) {
  const local = createMemo<LocalModel>((last) => {
    const seed = options.state ?? options.spec?.state;
    // SpecStream mutates nested state in place. Keep a detached snapshot of
    // each seed, but use its original identity to distinguish a new document.
    if (last && !seed && !last.seed) {
      return last;
    }
    const previous = structuredClone(snapshot(seed ?? {}));
    if (!last || last.seed !== seed) {
      return createLocalModel(seed, previous);
    }
    const current = last.store.getSnapshot();
    const next = rebaseState(last.previous, previous, current, options.spec);
    if (next === current) {
      // A stream removal can already be satisfied by a local clear. Advance
      // the diff baseline without notifying listeners of a nonexistent write.
      last.previous = previous;
      return last;
    }
    last.replace(next);
    return { ...last, previous };
  });
  const model = createMemo(() => {
    const external = options.store;
    return external ? { store: external } : local();
  });
  const store = () => model().store;
  const [revision, bump] = createSignal(0);
  createEffect(model, (current, previous) => {
    const onWrite = () => {
      bump((n) => n + 1);
      options.onStateChange?.(current.store.getSnapshot());
    };
    const unsubscribe = current.store.subscribe(onWrite);
    // Don't echo the patch to the host. Keep listening for local writes
    // made synchronously by subscribers handling that same patch.
    if (previous?.store === current.store && "notify" in current) {
      current.notify(onWrite);
    }
    return unsubscribe;
  });
  // Claim the server DOM before switching to the client's live store.
  const [serverSnapshot, setServerSnapshot] = createSignal(
    isServer || isHydrating(),
  );
  onSettled(() => {
    setServerSnapshot(false);
  });
  // Project immutable core snapshots so expressions only track the fields they read.
  const state = createProjection(() => {
    revision();
    const current = store();
    return serverSnapshot() && current.getServerSnapshot
      ? current.getServerSnapshot()
      : current.getSnapshot();
  });
  return { store, state };
}
