/**
 * Plain text from a message body. Bodies are Quill deltas (JSON), but some notifications carry a plain
 * string such as a task title, so anything that isn't a delta is handed back as it is rather than lost.
 */
export const plainTextOf = (body: string): string => {
  const trimmed = body.trim()
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return trimmed
  try {
    const parsed = JSON.parse(trimmed)
    const ops: { insert?: unknown }[] = Array.isArray(parsed) ? parsed : (parsed?.ops ?? [])
    return ops.map((o) => (typeof o.insert === "string" ? o.insert : "")).join("").replace(/\s+/g, " ").trim()
  } catch {
    return ""
  }
}
