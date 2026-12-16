import { defineSchema } from "@json-render/core";

/** The flat JSON Render UI format shared by Elmethis renderers. */
export const schema = defineSchema(
  (s) => ({
    spec: s.object({
      root: s.string(),
      elements: s.record(
        s.object({
          type: s.ref("catalog.components"),
          props: s.propsOf("catalog.components"),
          children: { ...s.array(s.string()), ...s.optional() },
          slots: { ...s.record(s.array(s.string())), ...s.optional() },
          visible: { ...s.any(), ...s.optional() },
          repeat: { ...s.any(), ...s.optional() },
          on: { ...s.eventsOf("catalog.components"), ...s.optional() },
          watch: { ...s.record(s.any()), ...s.optional() },
        }),
      ),
      state: { ...s.record(s.any()), ...s.optional() },
    }),
    catalog: s.object({
      components: s.map({
        props: s.zod(),
        slots: s.array(s.string()),
        events: s.array(s.string()),
        description: s.string(),
        example: s.any(),
      }),
      actions: s.map({ params: s.zod(), description: s.string() }),
    }),
  }),
  {
    builtInActions: [
      { name: "setState", description: "Write value at statePath." },
      {
        name: "pushState",
        description:
          "Append value to the array at statePath and optionally clear clearStatePath.",
      },
      {
        name: "removeState",
        description: "Remove the entry at index from the array at statePath.",
      },
    ],
  },
);
