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
  mapArray,
  Show,
  type Accessor,
  type Component,
} from "solid-js";

import { createRendererState } from "./state.js";

export interface ComponentContext<P = Record<string, unknown>> {
  /** Resolved props, including any catalog defaults and transformations. */
  props: P;
  /** Original specification, before resolving prop expressions. */
  element: UIElement;
  /** Zero-based visible position across repeated children or within a named slot. */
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

// Let the renderer guard both the view and its watchers with one validation.
// Key by the wrapper, so spreading a registry preserves the association.
export const registeredViews = new WeakMap<
  Component<ComponentContext>,
  {
    view: Component<ComponentContext>;
    parse: (
      props: Record<string, unknown>,
    ) => Record<string, unknown> | undefined;
  }
>();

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
  const { store, state } = createRendererState(props);
  const directives = createMemo(
    () => props.directives && createDirectiveRegistry(props.directives),
  );

  function lookup(id: string, parents: string[]) {
    const elements = props.spec?.elements;
    if (
      !elements ||
      parents.length >= 64 ||
      parents.includes(id) ||
      !Object.hasOwn(elements, id)
    ) {
      return undefined;
    }
    return elements[id];
  }

  function prepare(
    id: string,
    parents: string[],
    scope: Accessor<RepeatScope | undefined>,
  ) {
    // Read through the spec each time: SpecStream can reuse an element object
    // while replacing just one of its descendants or props.
    const element = () => lookup(id, parents);
    const context = (): PropResolutionContext & RepeatScope => ({
      ...scope(),
      stateModel: state,
      functions: props.functions,
      directives: directives(),
    });
    const visibility = createMemo(() =>
      element()?.repeat
        ? splitRepeatVisibility(element()?.visible, directives())
        : { container: element()?.visible, itemFilter: undefined },
    );
    const component = createMemo(() => {
      const type = element()?.type;
      return type && Object.hasOwn(props.registry, type)
        ? props.registry[type]
        : props.fallback;
    });
    const registered = createMemo(() => {
      const view = component();
      return view && registeredViews.get(view);
    });
    const resolved = createMemo(() => {
      if (
        !element()?.type ||
        !component() ||
        !evaluateVisibility(visibility().container, context())
      ) {
        return undefined;
      }
      const values = resolveElementProps(element()?.props ?? {}, context());
      const entry = registered();
      return entry ? entry.parse(values) : values;
    });
    const visible = createMemo(() => resolved() !== undefined);
    const view = () => registered()?.view ?? component();
    return {
      id,
      parents,
      scope,
      element,
      context,
      visibility,
      resolved,
      visible,
      view,
    };
  }

  function renderBranch(
    node: ReturnType<typeof prepare>,
    index?: Accessor<number>,
  ): JSX.Element {
    const { scope, element, context, visibility, resolved } = node;
    const View = dynamicComponent(node.view);
    const bindings = createMemo(() =>
      resolveBindings(element()?.props ?? {}, context()),
    );
    const setBound = (key: string, value: unknown) => {
      const target = store();
      const locate = scope()?.locateRepeat;
      const position = locate?.(target.getSnapshot());
      if (locate && !position) {
        return;
      }
      // A store write can move a keyed row before Solid commits the new bindings.
      const paths = position
        ? resolveBindings(element()?.props ?? {}, { ...context(), ...position })
        : bindings();
      if (paths && Object.hasOwn(paths, key)) {
        target.set(paths[key], value);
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
        if (!watch || !resolved()) {
          return undefined;
        }
        const paths = new Map(
          Object.entries(watch).map(([path, binding]) => {
            const value = getByPath(state, path);
            return [
              path,
              { binding, value: value == null ? value : deep(value) },
            ] as const;
          }),
        );
        return { store: store(), paths };
      },
      (values, previous) => {
        if (!values || values.store !== previous?.store) {
          return;
        }
        for (const [path, { binding, value }] of values.paths) {
          const prior = previous.paths.get(path);
          if (prior && !Object.is(prior.value, value)) {
            invoke(binding);
          }
        }
      },
    );
    const parents = [...node.parents, node.id];
    function children(slot?: string) {
      const ids = () =>
        slot === undefined ? element()?.children : element()?.slots?.[slot];
      const group = (childScope: Accessor<RepeatScope | undefined>) =>
        mapArray(ids, (id) => prepare(id, parents, childScope));
      const single = group(scope);
      const repeated = mapArray(
        () =>
          resolveRepeatRows(element()?.repeat, context()).filter((row) =>
            evaluateVisibility(visibility().itemFilter, {
              ...context(),
              ...row.scope,
            }),
          ),
        (row) => group(() => row().scope),
        { keyed: (row) => row.key },
      );
      // Keep resolution keyed by row and template. Filter only after validation
      // so invisible or incomplete siblings never consume display positions.
      const visible = () => {
        const nodes =
          slot === undefined && element()?.repeat
            ? repeated().flatMap((entries) => entries())
            : single();
        return nodes.filter((child) => child.visible());
      };
      return (
        <For each={visible()}>
          {(child, position) => renderBranch(child, () => position())}
        </For>
      );
    }
    return (
      <Show when={resolved()}>
        <View
          element={element()!}
          index={index?.()}
          props={resolved()!}
          bindings={bindings()}
          setBound={setBound}
          emit={emit}
          loading={props.loading ?? false}
          slot={children}
        >
          {children()}
        </View>
      </Show>
    );
  }

  return (
    <Show when={props.spec?.root} keyed>
      {(id) => renderBranch(prepare(id, [], () => undefined))}
    </Show>
  );
}
