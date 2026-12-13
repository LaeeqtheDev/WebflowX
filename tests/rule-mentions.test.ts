// @vitest-environment edge-runtime
/// <reference types="vite/client" />
import { describe, expect, it } from "vitest"
import { fill, fillDelta } from "../convex/rules"
import { mentionsAgent } from "../convex/agents"

// A rule that says "Welcome, {member}!" should produce a real mention: highlighted, and it opens that
// person's profile. A bare name looked like the mention was broken.
describe("filling in a rule's message", () => {
    const vars = { member: "Maya Chen", memberId: "mem123", person: "Dev Patel", personId: "mem456", task: "Check the loads" }

    it("still gives plain text for a rule that makes a task", () => {
        expect(fill("Send the recap for {meeting}", { meeting: "Monday sync" })).toBe("Send the recap for Monday sync")
        expect(fill("Hello {member}", {})).toBe("Hello ")
    })

    it("marks the person as a mention in the posted message", () => {
        const ops = JSON.parse(fillDelta("Welcome, {member}! Say hi.", vars)).ops
        expect(ops).toEqual([
            { insert: "Welcome, " },
            { insert: "Maya Chen", attributes: { mention: "mem123" } },
            { insert: "! Say hi." },
            { insert: "\n" },
        ])
    })

    it("mentions whoever finished the task, and leaves the task title as text", () => {
        const ops = JSON.parse(fillDelta("{person} finished: {task}", vars)).ops
        expect(ops[0]).toEqual({ insert: "Dev Patel", attributes: { mention: "mem456" } })
        expect(ops[1]).toEqual({ insert: " finished: " })
        expect(ops[2]).toEqual({ insert: "Check the loads" })
    })

    it("falls back to a plain name when there is no one to point at", () => {
        const ops = JSON.parse(fillDelta("{person} added a task", { person: "Repeating task" })).ops
        expect(ops[0]).toEqual({ insert: "Repeating task" })
    })

    it("drops a placeholder nothing was given for, without leaving an empty run", () => {
        const ops = JSON.parse(fillDelta("Welcome, {member}!", {})).ops
        expect(ops).toEqual([{ insert: "Welcome, " }, { insert: "!" }, { insert: "\n" }])
    })
})

describe("asking the agent in chat", () => {
    it("answers to @agent and to @agents, which is what people type", () => {
        for (const good of ["@agent what did we decide?", "hey @agents can you recap this", "(@Agent) ping", "@AGENTS?"]) {
            expect(mentionsAgent(good)).toBe(true)
        }
    })

    it("stays out of the way of anything that only looks like it", () => {
        for (const bad of ["@agentic is a word", "mail me at sam@agent.co", "agents are great", "@agency please"]) {
            expect(mentionsAgent(bad)).toBe(false)
        }
    })
})
