import { formatSpecIssues, validateSpec, type Spec } from "@json-render/core";
import { z } from "zod/v4";

import { elmethisBlockCatalog } from "./blocks";

export const ELMETHIS_BLOCK_CATALOG_ID = "elmethis-block";
/** Persisted block format, independent of the npm package version. */
export const ELMETHIS_BLOCK_CATALOG_VERSION = "0.1";

export interface ElmethisBlockDocument {
  readonly catalog: typeof ELMETHIS_BLOCK_CATALOG_ID;
  readonly version: typeof ELMETHIS_BLOCK_CATALOG_VERSION;
  readonly spec: Spec;
}

const envelope = z.strictObject({
  catalog: z.literal(ELMETHIS_BLOCK_CATALOG_ID, {
    error: "Unsupported block catalog",
  }),
  version: z.literal(ELMETHIS_BLOCK_CATALOG_VERSION, {
    error: "Unsupported block catalog version",
  }),
  spec: z.unknown(),
});

function currentDocument(input: unknown): ElmethisBlockDocument {
  const spec: Spec = elmethisBlockCatalog.zodSchema().parse(input);
  // Core strips unknown top-level keys. Never discard a version marker and
  // accidentally reinterpret an unsupported document as a legacy flat spec.
  if (input && typeof input === "object") {
    for (const field of Object.keys(input)) {
      if (!Object.hasOwn(spec, field)) {
        throw new TypeError(`Unexpected block spec field: ${field}`);
      }
    }
  }
  // Core accepts null event placeholders, but persisted specs use omission.
  for (const element of Object.values(spec.elements)) {
    if (element.on === null) {
      delete element.on;
    }
  }
  // validateSpec uses ordinary property lookup. An inherited name must not
  // satisfy a missing root, child or slot reference.
  const elements = { ...spec.elements };
  Object.setPrototypeOf(elements, null);
  const { valid, issues } = validateSpec({ ...spec, elements });
  if (!valid) {
    throw new TypeError(formatSpecIssues(issues));
  }
  return {
    catalog: ELMETHIS_BLOCK_CATALOG_ID,
    version: ELMETHIS_BLOCK_CATALOG_VERSION,
    spec,
  };
}

/** Validate a complete spec and wrap it for storage using the current catalog. */
export function createBlockDocument(spec: Spec): ElmethisBlockDocument {
  return currentDocument(spec);
}

/** Read a decoded document or a legacy flat spec. Throws on unsupported versions or invalid specs. */
export function parseBlockDocument(input: unknown): ElmethisBlockDocument {
  if (input && typeof input === "object" && Object.hasOwn(input, "root")) {
    return currentDocument(input);
  }
  return currentDocument(envelope.parse(input).spec);
}
