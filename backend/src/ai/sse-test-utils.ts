export function parseSseDataPayloads(writes: string[]): any[] {
  return writes
    .filter((entry) => entry.startsWith("data: "))
    .map((entry) => entry.replace(/^data:\s*/, "").trim())
    .filter((entry) => entry !== "[DONE]")
    .map((entry) => JSON.parse(entry));
}

export function parseSseRawDataPayloads(rawBody: string): any[] {
  if (!rawBody) return [];

  return rawBody
    .split(/\n\n/)
    .map((entry) => entry.trim())
    .filter((entry) => entry.startsWith("data: "))
    .map((entry) => entry.replace(/^data:\s*/, "").trim())
    .filter((entry) => entry !== "[DONE]")
    .map((entry) => JSON.parse(entry));
}

export function hasSseDoneEvent(rawBody: string): boolean {
  return /data:\s*\[DONE\]/.test(String(rawBody || ""));
}
