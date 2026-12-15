import {
  dispatchActions,
  resolveRepeatRows,
  type ActionOptions,
  type RepeatScope,
  type StateOptions,
} from "@elmethis/json-render";
import {
  createDirectiveRegistry,
  evaluateVisibility,
  getByPath,
  resolveBindings,
  resolveElementProps,
  splitRepeatVisibility,
  type ActionBinding,
  type ComputedFunction,
  type DirectiveDefinition,
  type PropResolutionContext,
  type Spec,
  type UIElement,
} from "@json-render/core";
import type { JSX } from "@solidjs/web";
import {
  createEffect,
  createMemo,
  deep,
  dynamicComponent,
  For,
  Show,
  type Component,
} from "solid-js";

import { createRendererState } from "./state";

export interface ComponentContext<P = Record<string, unknown>> {
  /** Resolved props, including any catalog defaults and transformations. */
  props: P;
  /** Original specification, before resolving prop expressions. */
  element: UIElement;
  /** Zero-based position in the parent's children or named slot. */
  index?: number;
  children?: JSX.Element;
  slot: (name: string) => JSX.Element;
  emit: (event: string, nativeEvent?: Event) => void;
  bindings?: Record<string, string>;
  /** Write a bound prop back to its $bindState or $bindItem path. */
  setBound: (prop: string, value: unknown) => void;
  loading: boolean;
}

export type ComponentRegistry = Record<string, Component<ComponentContext>>;

export interface RendererProps extends ActionOptions, StateOptions {
  spec: Spec | null;
  registry: ComponentRegistry;
  fallback?: Component<ComponentContext>;
  loading?: boolean;
  functions?: Record<string, ComputedFunction>;
  directives?: DirectiveDefinition[];
}

/** Render a flat spec. Missing references are allowed while a stream is arriving. */
export function Renderer(props: RendererProps): JSX.Element {
  const { store, state } = createRendererState(props, () => props.spec?.state);
  const directives = createMemo(
    () => props.directives && createDirectiveRegistry(props.directives),
  );

  function Branch(branch: {
    id: string;
    index?: number;
    parents: string[];
    scope?: RepeatScope;
  }): JSX.Element {
    // Read through the spec each time: SpecStream can reuse an element object
    // while replacing just one of its descendants or props.
    const element = () => {
      const elements = props.spec?.elements;
      if (
        !elements ||
        branch.parents.length >= 64 ||
        branch.parents.includes(branch.id) ||
        !Object.hasOwn(elements, branch.id)
      ) {
        return undefined;
      }
      return elements[branch.id];
    };
    const context = (): PropResolutionContext => ({
      ...branch.scope,
      stateModel: state,
      functions: props.functions,
      directives: directives(),
    });
    const visibility = createMemo(() =>
      element()?.repeat
        ? splitRepeatVisibility(element()?.visible, directives())
        : { container: element()?.visible, itemFilter: undefined },
    );
    const visible = () =>
      !!element()?.type &&
      evaluateVisibility(visibility().container, context());
    const component = createMemo(() => {
      const type = element()?.type;
      return type && Object.hasOwn(props.registry, type)
        ? props.registry[type]
        : props.fallback;
    });
    const View = dynamicComponent(component);
    const bindings = createMemo(() =>
      resolveBindings(element()?.props ?? {}, context()),
    );
    const setBound = (key: string, value: unknown) => {
      const paths = bindings();
      if (paths && Object.hasOwn(paths, key)) {
        store().set(paths[key], value);
      }
    };
    function invoke(
      binding: ActionBinding | ActionBinding[],
      nativeEvent?: Event,
    ) {
      const steps = Array.isArray(binding) ? binding : [binding];
      if (steps.some((step) => step.preventDefault)) {
        nativeEvent?.preventDefault();
      }
      void dispatchActions(steps, props, store(), context()).catch(
        (error: unknown) => {
          console.error(error);
        },
      );
    }
    function emit(event: string, nativeEvent?: Event) {
      const events = element()?.on;
      if (events && Object.hasOwn(events, event)) {
        invoke(events[event], nativeEvent);
      }
    }
    createEffect(
      () => {
        const watch = element()?.watch;
        if (!watch || !component() || !visible()) {
          return undefined;
        }
        return new Map(
          Object.entries(watch).map(([path, binding]) => [
            path,
            { binding, value: deep(getByPath(state, path)) },
          ]),
        );
      },
      (values, previous) => {
        if (!values || !previous) {
          return;
        }
        for (const [path, { binding, value }] of values) {
          const prior = previous.get(path);
          if (prior && !Object.is(prior.value, value)) {
            invoke(binding);
          }
        }
      },
    );
    const parents = createMemo(() => [...branch.parents, branch.id]);
    function children(scope: () => RepeatScope | undefined, slot?: string) {
      return (
        <For
          each={
            slot === undefined ? element()?.children : element()?.slots?.[slot]
          }
        >
          {(id, index) => (
            <Branch
              id={id}
              index={index()}
              parents={parents()}
              scope={scope()}
            />
          )}
        </For>
      );
    }
    const rows = () => resolveRepeatRows(element()?.repeat, context());
    return (
      <Show when={visible()}>
        <View
          element={element()!}
          index={branch.index}
          props={resolveElementProps(element()?.props ?? {}, context())}
          bindings={bindings()}
          setBound={setBound}
          emit={emit}
          loading={props.loading ?? false}
          slot={(name) => children(() => branch.scope, name)}
        >
          <Show
            when={!!element()?.repeat}
            fallback={children(() => branch.scope)}
          >
            <For each={rows()} keyed={(row) => row.key}>
              {(row) => (
                <Show
                  when={evaluateVisibility(visibility().itemFilter, {
                    ...context(),
                    ...row().scope,
                  })}
                >
                  {children(() => row().scope)}
                </Show>
              )}
            </For>
          </Show>
        </View>
      </Show>
    );
  }

  return (
    <Show when={props.spec?.root} keyed>
      {(id) => <Branch id={id} parents={[]} />}
    </Show>
  );
}
