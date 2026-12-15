import { rebaseState, type StateOptions } from "@elmethis/json-render";
import {
  createStateStore,
  type StateModel,
  type StateStore,
} from "@json-render/core";
import { isServer } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  createProjection,
  createSignal,
  snapshot,
} from "solid-js";

interface LocalModel {
  seed?: StateModel;
  previous: StateModel;
  store: StateStore;
}

export function createRendererState(
  options: StateOptions,
  initial: () => StateModel | undefined,
) {
  const local = createMemo<LocalModel>((last) => {
    const seed = options.state ?? initial();
    // SpecStream mutates nested state in place. Keep a detached snapshot of
    // each seed, but use its original identity to distinguish a new document.
    if (last && !seed && !last.seed) {
      return last;
    }
    const previous = structuredClone(snapshot(seed ?? {}));
    if (!last || last.seed !== seed) {
      return { seed, previous, store: createStateStore(previous) };
    }
    const current = last.store.getSnapshot();
    const next = rebaseState(last.previous, previous, current);
    return next === current
      ? last
      : { seed, previous, store: createStateStore(next) };
  });
  const store = createMemo(() => options.store ?? local().store);
  const [revision, bump] = createSignal(0);
  createEffect(store, (current) => {
    function onChange() {
      bump((n) => n + 1);
      options.onStateChange?.(current.getSnapshot());
    }
    return current.subscribe(onChange);
  });
  // Project immutable core snapshots so expressions only track the fields they read.
  const state = createProjection(() => {
    revision();
    const current = store();
    return isServer && current.getServerSnapshot
      ? current.getServerSnapshot()
      : current.getSnapshot();
  });
  return { store, state };
}
