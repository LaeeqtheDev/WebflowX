// Does the follow-up agent actually get it right?
//
// Everything else in this repo tests our own code with the model stubbed out. This calls the real
// model, with the real prompt the product sends, and grades what comes back. It needs a GROQ_API_KEY
// (or Cloudflare keys) and so is skipped everywhere one is not set, CI included.
//
//   GROQ_API_KEY=... npm run eval:agents
//
// Models are not deterministic, so one bad run is noise and a pattern is not. Read the printed table.
import { describe, expect, it } from "vitest"
import { complete } from "../convex/aiProviders"
import { prompt, tools, type Context } from "../convex/agentRunner"
import { FIXTURES, type Expected, type Fixture } from "./fixtures"

const hasKey = !!process.env.GROQ_API_KEY || !!(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN)

type Task = { title: string; assignee: string | null; due: string | null }
type Result = { fixture: string; proposed: Task[]; found: (Expected & { task: Task | null })[]; invented: Task[] }

const contextOf = (f: Fixture): Context => ({
    kind: "meetingFollowUp",
    meeting: {
        title: f.meeting.title,
        startedAt: new Date(f.meeting.startedAt).getTime(),
        summary: f.meeting.summary,
        transcript: f.meeting.transcript,
        participants: f.meeting.participants,
    },
    people: f.people.map((p) => ({ id: p.id, name: p.name, role: p.role })),
    openTasks: f.openTasks,
    recapChannel: "general",
})

/** Runs the agent's loop far enough to collect what it proposed. */
const propose = async (f: Fixture): Promise<Task[]> => {
    const now = new Date(`${f.today}T08:00:00Z`).getTime()
    const messages = [...prompt(contextOf(f), now)]
    const out: Task[] = []

    for (let step = 0; step < 6; step++) {
        const reply = await complete({ tier: "large", messages, tools: tools(true) })
        const calls = reply.message.tool_calls ?? []
        if (!calls.length) break
        messages.push({ role: "assistant", ...reply.message })
        let done = false
        for (const call of calls as { id: string; function: { name: string; arguments: string } }[]) {
            let args: Record<string, unknown> = {}
            try { args = JSON.parse(call.function.arguments || "{}") } catch { /* graded as a miss */ }
            if (call.function.name === "propose_task") {
                out.push({
                    title: String(args.title ?? ""),
                    assignee: (args.assignee_member_id as string) || null,
                    due: (args.due_date as string) || null,
                })
            }
            if (call.function.name === "finish") done = true
            messages.push({ role: "tool", tool_call_id: call.id, content: "ok" })
        }
        if (done) break
    }
    return out
}

/** Words that reverse the meaning of a title, so it cannot count as the action that was agreed. */
const NEGATIONS = ["don't", "do not", "dont", "cancel", "stop", "no longer", "avoid", "hold off", "postpone", "skip", "defer", "wait on", "not to"]

const grade = (f: Fixture, proposed: Task[]): Result => {
    const used = new Set<Task>()
    const found = f.expected.map((e) => {
        const no = [...NEGATIONS, ...(e.notMatch ?? [])]
        const task = proposed.find((t) => {
            const title = t.title.toLowerCase()
            return !used.has(t) && e.match.every((w) => title.includes(w)) && !no.some((w) => title.includes(w))
        }) ?? null
        if (task) used.add(task)
        return { ...e, task }
    })
    // anything left over that names parked work, or reverses something that was agreed
    const invented = proposed.filter((t) => {
        if (used.has(t)) return false
        const title = t.title.toLowerCase()
        return f.mustNotPropose.some((w) => title.includes(w)) || NEGATIONS.some((w) => title.includes(w))
    })
    return { fixture: f.name, proposed, found, invented }
}

describe.skipIf(!hasKey)("the follow-up agent, against the real model", () => {
    const results: Result[] = []

    for (const f of FIXTURES) {
        it(`${f.name}: proposes the agreed work, and nothing else`, async () => {
            const proposed = await propose(f)
            const r = grade(f, proposed)
            results.push(r)

            for (const e of r.found) {
                expect(e.task, `missed: a task matching ${e.match.join(" + ")}`).not.toBeNull()
                if (!e.task) continue
                expect(e.task.assignee, `wrong owner for "${e.task.title}"`).toBe(e.owner)
                expect(e.task.due ?? null, `wrong due date for "${e.task.title}"`).toBe(e.due)
            }
            expect(r.invented.map((t) => t.title), "invented work nobody agreed to").toEqual([])
            // anything beyond what was agreed is noise the team has to delete by hand
            expect(proposed.length, `proposed ${proposed.length}, expected ${f.expected.length}`).toBe(f.expected.length)
        }, 120_000)
    }

    it("prints what it did", () => {
        for (const r of results) {
            console.log(`\n--- ${r.fixture}`)
            if (!r.proposed.length) console.log("  (proposed nothing)")
            for (const t of r.proposed) console.log(`  • ${t.title}  [owner: ${t.assignee ?? "-"}] [due: ${t.due ?? "-"}]`)
            const hits = r.found.filter((e) => e.task && e.task.assignee === e.owner && (e.task.due ?? null) === e.due).length
            console.log(`  right: ${hits}/${r.found.length}   invented: ${r.invented.length}`)
        }
    })
})

describe.skipIf(hasKey)("the follow-up agent evals", () => {
    it("need a model key, so they are skipped here", () => {
        expect(hasKey).toBe(false)
    })
})
