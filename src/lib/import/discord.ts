import { unzipSync, strFromU8 } from "fflate"
import type { SlackChannel, SlackMessage } from "./slack"

// Reads exports made by DiscordChatExporter (JSON format): one file per channel, or a .zip of them.
// Discord's own "request my data" download only holds the requester's own messages, so it is not used here.
// The result has the same shape as a Slack import, so the same importer posts it.

type RawMention = { id?: string; name?: string; nickname?: string }
type RawMessage = {
  type?: string
  timestamp?: string
  content?: string
  author?: { name?: string; nickname?: string }
  attachments?: { fileName?: string }[]
  embeds?: { title?: string; url?: string }[]
  mentions?: RawMention[]
  reference?: { messageId?: string | null }
}
type RawExport = { channel?: { id?: string; name?: string; topic?: string | null }; messages?: RawMessage[] }

const KEEP_TYPES = new Set(["Default", "Reply"])

/** Turns Discord's message markup into plain readable text. */
export function cleanDiscordText(raw: string, mentions: RawMention[] = []): string {
  const names = new Map(mentions.filter((m) => m.id).map((m) => [m.id!, m.nickname || m.name || "someone"]))
  return raw
    .replace(/<@!?(\d+)>/g, (_, id) => `@${names.get(id) ?? "someone"}`)
    .replace(/<@&\d+>/g, "@role")
    .replace(/<#\d+>/g, "#channel")
    .replace(/<a?:(\w+):\d+>/g, ":$1:")
    .replace(/<t:\d+(?::[a-zA-Z])?>/g, "")
}

function readOne(raw: unknown): SlackChannel | null {
  const data = raw as RawExport
  if (!data || typeof data !== "object" || !Array.isArray(data.messages) || !data.channel?.name) return null
  const messages: SlackMessage[] = []
  for (const m of data.messages) {
    if (m.type && !KEEP_TYPES.has(m.type)) continue
    const extras = [
      ...(m.attachments ?? []).map((a) => a.fileName).filter(Boolean),
    ] as string[]
    let text = cleanDiscordText(m.content ?? "", m.mentions).trim()
    if (!text) text = (m.embeds ?? []).map((e) => e.title || e.url).filter(Boolean).join(" ")
    if (extras.length) text += `${text ? "\n" : ""}[Files in Discord: ${extras.join(", ")}]`
    if (!text) continue
    const ts = Date.parse(m.timestamp ?? "")
    if (!ts) continue
    messages.push({ author: m.author?.nickname || m.author?.name || "Someone", ts, text, isReply: m.type === "Reply" || !!m.reference?.messageId })
  }
  messages.sort((a, b) => a.ts - b.ts)
  return { name: data.channel.name, description: (data.channel.topic ?? "").slice(0, 250), messages }
}

/** Accepts the bytes of a .zip of channel exports, or of a single channel's .json. */
export function parseDiscordExport(bytes: Uint8Array): SlackChannel[] {
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b
  const parts: unknown[] = []
  if (isZip) {
    const files = unzipSync(bytes, { filter: (f) => f.name.endsWith(".json") && f.originalSize < 100_000_000 })
    for (const k of Object.keys(files)) {
      try { parts.push(JSON.parse(strFromU8(files[k]))) } catch { /* skip files that are not JSON */ }
    }
  } else {
    try { parts.push(JSON.parse(strFromU8(bytes))) } catch { /* handled below */ }
  }
  const out = parts.map(readOne).filter((c): c is SlackChannel => !!c)
  if (out.length === 0) throw new Error("This does not look like a DiscordChatExporter export. Export channels as JSON and try again.")
  // two exports of the same channel are merged
  const byName = new Map<string, SlackChannel>()
  for (const c of out) {
    const have = byName.get(c.name)
    if (have) have.messages = [...have.messages, ...c.messages].sort((a, b) => a.ts - b.ts)
    else byName.set(c.name, c)
  }
  return [...byName.values()]
}
