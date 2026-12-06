import {
  parseToolInput,
  type ToolInput,
  type ToolName,
} from "@prophet/shared/schemas/tool-catalogue";

export function toolInput<Name extends ToolName>({
  name,
  input,
}: {
  name: Name;
  input: Record<string, unknown>;
}): ToolInput<Name> {
  const checked = parseToolInput({ name, input });
  if (!checked.ok) throw new Error(checked.error);
  return checked.input;
}
