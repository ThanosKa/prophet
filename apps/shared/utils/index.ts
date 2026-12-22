export * from "./balance";
export * from "./text";

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function formatDate(date: Date | string): string {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function truncate({
  text,
  maxLength,
}: {
  text: string;
  maxLength: number;
}): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + "...";
}

export * from "./attempt";
