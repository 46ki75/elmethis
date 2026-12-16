import type {
  Catalog,
  InferActionParams,
  InferCatalogActions,
  SchemaDefinition,
} from "@json-render/core";
import type { ZodType } from "zod";

import type { ActionHandler } from "./actions";

/** Catalog entries needed to bind a renderer, independent of its component type. */
export type RendererCatalog = Catalog<
  SchemaDefinition,
  {
    components: Record<string, { props: ZodType }>;
    actions: Record<string, { params?: ZodType }>;
  }
>;

export type ActionHandlers<C extends RendererCatalog> = {
  [K in keyof InferCatalogActions<C>]: ActionHandler<InferActionParams<C, K>>;
};

/** Validate resolved parameters before passing them to typed application handlers. */
export function defineActionHandlers<C extends RendererCatalog>(
  catalog: C,
  actions?: ActionHandlers<C>,
): Record<string, ActionHandler> {
  const handlers = Object.create(null) as Record<string, ActionHandler>;
  for (const name of catalog.actionNames) {
    if (!actions || !Object.hasOwn(actions, name)) {
      continue;
    }
    const handler = actions[name as keyof ActionHandlers<C>] as ActionHandler;
    const validator = catalog.data.actions[name].params;
    handlers[name] = (params, store) =>
      handler(
        validator
          ? (validator.parse(params) as Record<string, unknown>)
          : params,
        store,
      );
  }
  return handlers;
}
