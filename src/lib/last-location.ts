// Remembers the last channel someone had open so opening the app can go straight there. Without it, /dashboard waits
// for the workspace list, then the workspace page waits for three more queries, and only then the channel starts to
// load: three round trips in a row before any message appears, painful on a slow connection.
const KEY = "wfx:last-path"
const SHAPE = /^\/dashboard\/workspace\/[A-Za-z0-9]+\/channel\/[A-Za-z0-9]+$/

// The path is stored with the account it belongs to. Two people using the same browser, or one person
// with a second account, must not be sent to a workspace the signed-in account cannot open.
export const rememberLocation = (path: string, userId?: string) => {
  if (!SHAPE.test(path)) return
  try { window.localStorage.setItem(KEY, JSON.stringify({ path, userId: userId ?? null })) } catch { /* private mode */ }
}

export const lastLocation = (userId?: string): string | null => {
  try {
    const raw = window.localStorage.getItem(KEY)
    if (!raw) return null
    // older entries were the bare path, with no account against them: ignore rather than guess
    if (!raw.startsWith("{")) return null
    const saved = JSON.parse(raw) as { path?: unknown; userId?: unknown }
    if (typeof saved.path !== "string" || !SHAPE.test(saved.path)) return null
    if (!userId || saved.userId !== userId) return null
    return saved.path
  } catch { return null }
}

export const forgetLocation = () => {
  try { window.localStorage.removeItem(KEY) } catch { /* private mode */ }
}
