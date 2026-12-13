"use client"
// A copy, on this device, of the last channel someone had open.
//
// Reloading while offline used to land on a dead-end page: no messages, no tasks, nothing to read.
// This keeps a small, plain-text copy of the last channel so that page can show what they were
// reading. It is written only while the app is online and working, read only by the offline page,
// and wiped on sign-out - a shared computer must not keep someone's messages after they leave.
//
// Deliberately small: one channel, the most recent messages, text only. No attachments, no reactions,
// no direct messages, no other channels.

const DB = "wfx-offline"
const STORE = "snapshot"
const KEY = "last"
export const MAX_MESSAGES = 40
const MAX_CHARS = 600

export type SnapshotMessage = { who: string; text: string; at: number }
export type Snapshot = {
    savedAt: number
    workspace: string
    channel: string
    path: string
    messages: SnapshotMessage[]
    tasks: { title: string; due: number | null }[]
}

const open = (): Promise<IDBDatabase | null> =>
    new Promise((resolve) => {
        try {
            if (typeof indexedDB === "undefined") return resolve(null)
            const req = indexedDB.open(DB, 1)
            req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE) }
            req.onsuccess = () => resolve(req.result)
            req.onerror = () => resolve(null)
            req.onblocked = () => resolve(null)
        } catch {
            resolve(null)
        }
    })

const run = async <T,>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest): Promise<T | null> => {
    const db = await open()
    if (!db) return null
    return new Promise((resolve) => {
        try {
            const req = work(db.transaction(STORE, mode).objectStore(STORE))
            req.onsuccess = () => resolve(req.result as T)
            req.onerror = () => resolve(null)
        } catch {
            resolve(null)
        }
    })
}

/** Trims a channel to what the offline page can usefully show. */
export const snapshotOf = (
    o: { workspace: string; channel: string; path: string; messages: SnapshotMessage[]; tasks?: { title: string; due: number | null }[] },
): Snapshot => ({
    savedAt: Date.now(),
    workspace: o.workspace.slice(0, 80),
    channel: o.channel.slice(0, 80),
    path: o.path.slice(0, 300),
    messages: o.messages
        .filter((m) => m.text.trim())
        .slice(-MAX_MESSAGES)
        .map((m) => ({ who: m.who.slice(0, 60), text: m.text.slice(0, MAX_CHARS), at: m.at })),
    tasks: (o.tasks ?? []).slice(0, 15).map((t) => ({ title: t.title.slice(0, 140), due: t.due })),
})

// Once sign-out has started, nothing may write again: a save already in flight would otherwise put the
// previous person's messages back on a shared computer moments after we cleared them.
let closed = false

export const saveSnapshot = async (s: Snapshot) => {
    if (closed) return
    await run("readwrite", (store) => store.put(s, KEY))
    if (closed) await run("readwrite", (store) => store.delete(KEY)) // it signed out while we were writing
}
export const readSnapshot = async (): Promise<Snapshot | null> => await run<Snapshot>("readonly", (store) => store.get(KEY))
export const clearSnapshot = async () => {
    closed = true
    await run("readwrite", (store) => store.delete(KEY))
}
