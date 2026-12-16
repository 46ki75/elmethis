import { Renderer, type Spec } from "@elmethis/solid-json-render";
import { elmethisBlockRegistry } from "@elmethis/solid-json-render/blocks";
import { schema } from "@elmethis/solid-json-render/schema";

export const document = (spec: Spec) =>
  Renderer({ registry: elmethisBlockRegistry, spec });
export { schema };
