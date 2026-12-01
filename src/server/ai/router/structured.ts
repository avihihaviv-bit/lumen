import { z } from "zod";
import { extractJson } from "./http";
import { ProviderError } from "./types";

export function jsonSchemaOf(schema: z.ZodType<unknown>) {
  const s = z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>;
  delete s.$schema;
  return s;
}

/** Instruction appended to the system prompt for providers without native schema-constrained output. */
export function schemaInstruction(schema: z.ZodType<unknown>, name: string) {
  return `\n\nOutput format: respond with ONLY one JSON object (no prose, no markdown fences) named "${name}" that matches this JSON Schema exactly:\n${JSON.stringify(jsonSchemaOf(schema))}`;
}

export function parseStructured<T>(schema: z.ZodType<T>, text: string, name: string): T {
  const json = extractJson(text);
  const r = schema.safeParse(json);
  if (!r.success) throw new ProviderError("invalid_response", `${name}: ${r.error.message.slice(0, 200)}`);
  return r.data;
}
