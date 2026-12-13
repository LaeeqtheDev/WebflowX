import { QueryCtx } from "./_generated/server"
import { Id } from "./_generated/dataModel"

export type Plan = "free" | "startup" | "growth" | "enterprise" | "custom"

export const PLANS = {
    free: {
        name: "Free",
        price: 0,
        workspaces: 1,
        members: 10,
        guests: 0,
        channels: 5,
        personalNotes: 10,
        workspaceNotes: 20,
        docs: 10,
        dbRows: 300,
        meetings: 3,
        aiSummaries: 1,
        agentRuns: 5,
        apiKeys: 0,
        incomingHooks: 0,
        outgoingHooks: 0,
        githubHooks: 0,
        storageMb: 100,
        voiceMinutes: 120,
        transcriptMinutes: 60,
        meetingMinutes: 40,
        meetingPeople: 5,
        aiEdits: 20,
        recurring: 2,
        rules: 3,
    },
    startup: {
        name: "Startup",
        price: 49,
        workspaces: 3,
        members: 75,
        guests: 5,
        channels: 20,
        personalNotes: 50,
        workspaceNotes: 100,
        docs: 100,
        dbRows: 5_000,
        meetings: 20,
        aiSummaries: 10,
        agentRuns: 50,
        apiKeys: 3,
        incomingHooks: 5,
        outgoingHooks: 0,
        githubHooks: 0,
        storageMb: 5_000,
        voiceMinutes: 3_000,
        transcriptMinutes: 600,
        meetingMinutes: 90,
        meetingPeople: 12,
        aiEdits: 300,
        recurring: 10,
        rules: 15,
    },
    growth: {
        name: "Growth",
        price: 129,
        workspaces: 10,
        members: 150,
        guests: 25,
        channels: 50,
        personalNotes: -1, // unlimited
        workspaceNotes: -1,
        docs: 500,
        dbRows: 50_000,
        meetings: 50,
        aiSummaries: 30,
        agentRuns: 200,
        apiKeys: 10,
        incomingHooks: 20,
        outgoingHooks: 10,
        githubHooks: 5,
        storageMb: 50_000,
        voiceMinutes: 12_000,
        transcriptMinutes: 2_400,
        meetingMinutes: 180,
        meetingPeople: 30,
        aiEdits: 1_000,
        recurring: 50,
        rules: 50,
    },
    enterprise: {
        name: "Enterprise",
        price: 399,
        // Nothing here is unlimited any more. A 400-seat company on $399 would cost more to serve than it pays,
        // so the big buyers go to Custom, where the price is agreed before the limits are.
        workspaces: 25,
        members: 500,
        guests: 100,
        channels: 200,
        personalNotes: 2_000,
        workspaceNotes: 2_000,
        docs: 2_000,
        dbRows: 250_000,
        meetings: 200,   // meetings and AI summaries cost real money per use, so even Enterprise has a (generous) cap
        aiSummaries: 150,
        agentRuns: 1_000,
        apiKeys: 50,
        incomingHooks: 100,
        outgoingHooks: 50,
        githubHooks: 25,
        storageMb: 250_000, // 250 GB
        voiceMinutes: 50_000,
        transcriptMinutes: 10_000,
        meetingMinutes: 300,
        meetingPeople: 100,
        aiEdits: 5_000,
        recurring: 200,
        rules: 200,
    },
    // Not for sale on the site: an owner sets this by hand after agreeing a price, so the cost is covered by the
    // contract rather than by a cap. The metered services still have a ceiling high enough never to be met by a
    // real team, so a mistyped plan can't run up a bill with no top.
    custom: {
        name: "Custom",
        price: -1, // "let's talk"
        workspaces: -1,
        members: -1,
        guests: -1,
        channels: -1,
        personalNotes: -1,
        workspaceNotes: -1,
        docs: -1,
        dbRows: -1,
        meetings: 2_000,
        aiSummaries: 1_500,
        agentRuns: 10_000,
        apiKeys: -1,
        incomingHooks: -1,
        outgoingHooks: -1,
        githubHooks: -1,
        storageMb: 2_000_000, // 2 TB fair use
        voiceMinutes: 500_000,
        transcriptMinutes: 100_000,
        meetingMinutes: 1_440,
        meetingPeople: 300,
        aiEdits: 50_000,
        recurring: -1,
        rules: -1,
    },
}

// Every plan now keeps and shows full message history. HISTORY_DAYS_FREE is kept for the retention of removed members' messages.
export const HISTORY_DAYS_FREE = 90
// Rounded down to the start of the (UTC) day. Paginated message lists put the cutoff in their index range, and
// Convex only accepts a "load more" cursor for the exact same range: a cutoff that moved every millisecond made
// every page after the first fail with "InvalidCursor". Now it only changes once a day.
const DAY_MS = 24 * 60 * 60 * 1000
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const historyCutoff = (_plan?: string): number | null => null

export const getPlan = (plan?: string): Plan => {
    if (plan === "startup" || plan === "growth" || plan === "enterprise" || plan === "custom") return plan
    return "free"
}

// On paid plans agent runs grow with the group: the plan's monthly runs plus a few for every other person
// (guests don't count), so a full workspace doesn't hit the wall on day one. Enterprise has plenty already.
// Free stays a flat allowance however many people join: every run costs us money, and a 50-person free
// workspace would otherwise run up a bill before anyone has paid anything.
export const RUNS_PER_PERSON: Record<Plan, number> = { free: 0, startup: 2, growth: 4, enterprise: 0, custom: 0 }

// A new free workspace gets a bigger allowance for its first two weeks. Five runs a month is the right
// long-run price for us, but it is the wrong number for someone deciding whether this is worth paying for:
// nobody buys what they have not seen work. After the window it drops to the plan's normal allowance.
export const TRIAL_DAYS = 14
export const TRIAL_RUNS = 25

export const trialRunsLeftDays = (createdAt: number, now = Date.now()) =>
    Math.min(TRIAL_DAYS, Math.max(0, Math.ceil((createdAt + TRIAL_DAYS * DAY_MS - now) / DAY_MS)))

/**
 * The plan's agent-run allowance, and the moment to start counting runs from.
 *
 * `countFrom` matters: during the first-two-weeks allowance the 25 runs are for the whole window, so they
 * are counted from when the workspace was made. Counting them per calendar month instead would hand a
 * workspace created near the end of a month a second 25 on the 1st. Outside the window, callers count from
 * the start of the month as usual, which is what `countFrom: null` means.
 */
export const agentRunLimit = async (
    ctx: QueryCtx,
    workspaceId: Id<"workspaces">,
): Promise<{ limit: number; plan: Plan; trialDaysLeft: number; countFrom: number | null }> => {
    const workspace = await ctx.db.get(workspaceId)
    const plan = getPlan(workspace?.plan)
    const base = PLANS[plan].agentRuns
    if (base === -1) return { limit: -1, plan, trialDaysLeft: 0, countFrom: null }

    // first two weeks on Free: enough runs to actually try the agents out
    const trialDaysLeft = plan === "free" && workspace ? trialRunsLeftDays(workspace._creationTime) : 0
    if (trialDaysLeft > 0 && workspace) {
        return { limit: Math.max(base, TRIAL_RUNS), plan, trialDaysLeft, countFrom: workspace._creationTime }
    }

    const bonus = RUNS_PER_PERSON[plan]
    if (!bonus) return { limit: base, plan, trialDaysLeft: 0, countFrom: null }
    const cap = PLANS[plan].members === -1 ? 200 : PLANS[plan].members
    const people = (await ctx.db.query("members").withIndex("byWorkspaceId", (q) => q.eq("workspaceId", workspaceId)).take(cap + 30)).filter((m) => m.role !== "guest").length
    return { limit: base + bonus * Math.max(0, Math.min(people, cap) - 1), plan, trialDaysLeft: 0, countFrom: null }
}

export const checkLimit = async (
    ctx: QueryCtx,
    workspaceId: Id<"workspaces">,
    feature: keyof typeof PLANS["free"],
    currentCount: number
): Promise<{ allowed: boolean; limit: number; plan: Plan }> => {
    const workspace = await ctx.db.get(workspaceId)
    const plan = getPlan(workspace?.plan)
    const limit = PLANS[plan][feature] as number

    if (limit === -1) return { allowed: true, limit: -1, plan }

    return {
        allowed: currentCount < limit,
        limit,
        plan
    }
}

// Like checkLimit, but only reads as many rows as the plan could possibly allow (never the whole table).
// `count(cap)` must return how many rows exist, reading at most `cap` of them.
export const checkLimitLazy = async (
    ctx: QueryCtx,
    workspaceId: Id<"workspaces">,
    feature: keyof typeof PLANS["free"],
    count: (cap: number) => Promise<number>
): Promise<{ allowed: boolean; limit: number; plan: Plan }> => {
    const workspace = await ctx.db.get(workspaceId)
    const plan = getPlan(workspace?.plan)
    const limit = PLANS[plan][feature] as number
    if (limit === -1) return { allowed: true, limit: -1, plan }
    const n = await count(limit)
    return { allowed: n < limit, limit, plan }
}

// What happens to a person's messages and reactions after they leave or are removed from a workspace.
// They stay visible (under the name the person had) for as long as the plan keeps history: 90 days on Free,
// and for good on paid plans, which keep full history. Returns the number of days, or null for "keep".
export const REMOVED_CONTENT_DAYS_FREE = HISTORY_DAYS_FREE
export const removedContentDays = (plan?: string): number | null =>
    getPlan(plan) === "free" ? REMOVED_CONTENT_DAYS_FREE : null
