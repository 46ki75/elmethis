import {
  defineActionHandlers,
  type ActionHandlers,
  type RendererCatalog,
} from "@elmethis/json-render";
import type {
  InferCatalogComponents,
  InferComponentProps,
} from "@json-render/core";
import { createMemo, Show, type Component } from "solid-js";

import {
  registeredViews,
  Renderer,
  type ComponentContext,
  type ComponentRegistry,
  type RendererProps,
} from "./renderer.jsx";

export type Components<C extends RendererCatalog> = {
  [K in keyof InferCatalogComponents<C>]: Component<
    ComponentContext<InferComponentProps<C, K>>
  >;
};

export interface RegistryOptions<C extends RendererCatalog> {
  components: Components<C>;
  actions?: ActionHandlers<C>;
}

/** Adapt typed components and handlers only after validating the resolved values. */
export function defineRegistry<C extends RendererCatalog>(
  catalog: C,
  options: RegistryOptions<C>,
) {
  const registry = Object.create(null) as ComponentRegistry;
  const handlers = defineActionHandlers(catalog, options.actions);
  for (const name of catalog.componentNames) {
    if (!Object.hasOwn(options.components, name)) {
      continue;
    }
    const View = options.components[
      name as keyof Components<C>
    ] as Component<ComponentContext>;
    const validator = catalog.data.components[name].props;
    const parse = (props: Record<string, unknown>) =>
      validator.safeParse(props).data as Record<string, unknown> | undefined;
    // A registry entry can also be called directly, without Renderer.
    registry[name] = (ctx) => {
      const parsed = createMemo(() => parse(ctx.props));
      return (
        <Show when={parsed()}>
          <View {...ctx} props={parsed()!} />
        </Show>
      );
    };
    registeredViews.set(registry[name], { view: View, parse });
  }
  return { registry, handlers };
}

/** Bind a catalog and its components once; each mount still owns its own state. */
export function createRenderer<C extends RendererCatalog>(
  catalog: C,
  components: Components<C>,
) {
  const { registry } = defineRegistry(catalog, { components });
  return (props: Omit<RendererProps, "registry">) => (
    <Renderer {...props} registry={registry} />
  );
}
