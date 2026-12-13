// What goes inside the example workspace. One set per kind of team, so a dispatch company sees loads and
// detention while an agency sees clients and a kickoff. Every word is written here: no AI, nothing random,
// and the same example every time, which makes it safe to show a stranger.

export const DEMO_KINDS = ["dispatch", "agency", "software", "class", "friends"] as const
export type DemoKind = (typeof DEMO_KINDS)[number]

export type DemoPerson = { email: string; name: string; title: string }
export type DemoSet = {
    name: string
    channels: { name: string; description: string }[]
    cast: DemoPerson[]
    /** who says what, and where. `me` is the person looking around. */
    messages: { channel: string; who: string | "me"; body: string }[]
    meeting: { title: string; summary: string[] }
    /** recap the follow-up agent posted after the call */
    recap: { channel: string; lines: string[] }
    tasks: { title: string; status: "todo" | "in_progress" | "done"; who: string; dueInHours: number | null; priority: "low" | "medium" | "high" }[]
    note: { title: string; body: string }
}

const person = (first: string, name: string, title: string): DemoPerson => ({ email: `example.${first}@webflowx.invalid`, name, title })

const INTRO =
    "This is an example workspace, already filled in, so you can see how a real one works. Look around: the channels, the board, and the meeting that turned itself into tasks. Nothing here is shared with anyone, and you can delete it whenever you like."

export const DEMO_SETS: Record<DemoKind, DemoSet> = {
    dispatch: {
        name: "Northwind Dispatch (example)",
        cast: [person("maya", "Maya Chen", "Dispatch lead"), person("dev", "Dev Patel", "Driver"), person("sofia", "Sofia Alvarez", "Billing"), person("liam", "Liam Reed", "Fleet")],
        channels: [
            { name: "general", description: "Everything that doesn't belong anywhere else" },
            { name: "loads", description: "Today's loads and who is driving each one" },
            { name: "drivers", description: "Driver check-ins and availability" },
            { name: "issues", description: "Late pickups, detention and anything that needs a decision" },
        ],
        messages: [
            { channel: "general", who: "me", body: INTRO },
            { channel: "loads", who: "Maya Chen", body: "Morning. 14 loads today, three are tight. Dev, you have the Harbour run." },
            { channel: "loads", who: "Dev Patel", body: "Got it. Leaving the yard now, back around 2." },
            { channel: "drivers", who: "Liam Reed", body: "Unit 12 is back from the shop, brakes done. Free from tomorrow." },
            { channel: "issues", who: "Dev Patel", body: "Harbour gate is backed up, looks like 40 minutes of detention." },
            { channel: "issues", who: "Sofia Alvarez", body: "Noted. I'll need the arrival time and the gate photo for the invoice." },
        ],
        meeting: {
            title: "Morning dispatch handover",
            summary: ["Decisions", "Harbour run goes to Dev, back by 2pm.", "Detention at the Harbour gate is billable: Sofia needs the arrival time and a gate photo.", "Unit 12 is back in service from tomorrow.", "", "Action items", "Dev: send the gate photo and arrival time", "Sofia: add detention to the Harbour invoice", "Liam: put unit 12 back on tomorrow's board"],
        },
        recap: { channel: "loads", lines: ["Recap: Morning dispatch handover", "", "Harbour run goes to Dev, back by 2pm. Detention at the Harbour gate is billable. Unit 12 is back in service tomorrow.", "", "3 tasks added to the board: Dev (gate photo, today), Sofia (detention on the invoice, tomorrow), Liam (unit 12 on the board)."] },
        tasks: [
            { title: "Send the gate photo and arrival time", status: "todo", who: "Dev Patel", dueInHours: 4, priority: "high" },
            { title: "Add detention to the Harbour invoice", status: "todo", who: "Sofia Alvarez", dueInHours: 28, priority: "high" },
            { title: "Put unit 12 back on tomorrow's board", status: "todo", who: "Liam Reed", dueInHours: 20, priority: "medium" },
            { title: "Chase the missing proof of delivery from Friday", status: "in_progress", who: "Sofia Alvarez", dueInHours: -6, priority: "high" },
            { title: "Confirm next week's driver rota", status: "done", who: "Maya Chen", dueInHours: null, priority: "medium" },
        ],
        note: { title: "Load handoff", body: "Load number:\nPickup and drop-off:\nDriver:\nSpecial instructions:\nContact on arrival:\n" },
    },

    agency: {
        name: "Fieldwork Studio (example)",
        cast: [person("maya", "Maya Chen", "Account lead"), person("dev", "Dev Patel", "Developer"), person("sofia", "Sofia Alvarez", "Designer"), person("liam", "Liam Reed", "Copywriter")],
        channels: [
            { name: "general", description: "Everything that doesn't belong anywhere else" },
            { name: "clients", description: "One thread per client, and anything they have asked for" },
            { name: "delivery", description: "What is shipping this week" },
            { name: "design", description: "Work in progress and feedback" },
        ],
        messages: [
            { channel: "general", who: "me", body: INTRO },
            { channel: "clients", who: "Maya Chen", body: "Brightside signed. Kickoff is Thursday, they want the new site live before the trade show." },
            { channel: "design", who: "Sofia Alvarez", body: "First homepage direction is in Docs. The hero photo is a placeholder until they send theirs." },
            { channel: "delivery", who: "Dev Patel", body: "Staging is up. Forms are not wired to their CRM yet, waiting on the API key." },
            { channel: "clients", who: "Liam Reed", body: "They came back on the copy: shorter headline, keep the guarantee line." },
        ],
        meeting: {
            title: "Brightside kickoff",
            summary: ["Decisions", "Launch is the Monday before the trade show.", "Scope is five pages, no blog for now.", "They send photography by Friday, placeholders until then.", "", "Action items", "Sofia: homepage direction for review", "Dev: get the CRM key and wire the forms", "Liam: rewrite the headline, keep the guarantee"],
        },
        recap: { channel: "clients", lines: ["Recap: Brightside kickoff", "", "Launch is the Monday before the trade show. Five pages, no blog. Photography lands Friday.", "", "3 tasks added to the board: Sofia (homepage direction), Dev (CRM key and forms), Liam (headline rewrite)."] },
        tasks: [
            { title: "Homepage direction for review", status: "in_progress", who: "Sofia Alvarez", dueInHours: 26, priority: "high" },
            { title: "Get the CRM key and wire the forms", status: "todo", who: "Dev Patel", dueInHours: 48, priority: "high" },
            { title: "Rewrite the headline, keep the guarantee", status: "todo", who: "Liam Reed", dueInHours: 20, priority: "medium" },
            { title: "Chase Brightside for the photography", status: "todo", who: "Maya Chen", dueInHours: -4, priority: "high" },
            { title: "Send the signed scope to accounts", status: "done", who: "Maya Chen", dueInHours: null, priority: "low" },
        ],
        note: { title: "Project brief", body: "Client:\nWhat they want:\nWhat success looks like:\nDeadline:\nWho does what:\nWhat we need from them:\n" },
    },

    software: {
        name: "Harbour Labs (example)",
        cast: [person("maya", "Maya Chen", "Product"), person("dev", "Dev Patel", "Engineer"), person("sofia", "Sofia Alvarez", "Engineer"), person("liam", "Liam Reed", "Support")],
        channels: [
            { name: "general", description: "Everything that doesn't belong anywhere else" },
            { name: "engineering", description: "What we are building and why" },
            { name: "releases", description: "What shipped, and when" },
            { name: "bugs", description: "Anything broken, with how to reproduce it" },
        ],
        messages: [
            { channel: "general", who: "me", body: INTRO },
            { channel: "bugs", who: "Liam Reed", body: "Two customers can't pay on mobile Safari. The button does nothing on tap." },
            { channel: "engineering", who: "Dev Patel", body: "Reproduced. It's the overlay swallowing the tap. Fix is small." },
            { channel: "releases", who: "Sofia Alvarez", body: "0.9.4 is out: search is faster and the export no longer times out on big workspaces." },
            { channel: "engineering", who: "Maya Chen", body: "Can we get the checkout fix out today rather than waiting for Thursday's release?" },
        ],
        meeting: {
            title: "Weekly product sync",
            summary: ["Decisions", "The checkout fix ships today, not Thursday.", "Launch date stays the 18th.", "Onboarding survey goes to beta users on Monday.", "", "Action items", "Dev: deploy the checkout fix", "Sofia: write the release note", "Liam: tell the two customers once it is out"],
        },
        recap: { channel: "releases", lines: ["Recap: Weekly product sync", "", "Checkout fix ships today. Launch stays on the 18th. Survey goes to beta users Monday.", "", "3 tasks added to the board: Dev (deploy the fix), Sofia (release note), Liam (tell the customers)."] },
        tasks: [
            { title: "Deploy the checkout fix", status: "in_progress", who: "Dev Patel", dueInHours: 5, priority: "high" },
            { title: "Write the release note", status: "todo", who: "Sofia Alvarez", dueInHours: 22, priority: "medium" },
            { title: "Tell the two customers once it is out", status: "todo", who: "Liam Reed", dueInHours: 8, priority: "medium" },
            { title: "Work out why search is slow on big workspaces", status: "todo", who: "Sofia Alvarez", dueInHours: -10, priority: "high" },
            { title: "Set up error monitoring", status: "done", who: "Dev Patel", dueInHours: null, priority: "low" },
        ],
        note: { title: "Bug report", body: "What happened:\nWhat should have happened:\nSteps to reproduce:\nBrowser or device:\nHow many customers:\n" },
    },

    class: {
        name: "Physics 201 (example)",
        cast: [person("maya", "Maya Chen", "Teacher"), person("dev", "Dev Patel", "Student"), person("sofia", "Sofia Alvarez", "Student"), person("liam", "Liam Reed", "Teaching assistant")],
        channels: [
            { name: "general", description: "Everything that doesn't belong anywhere else" },
            { name: "homework", description: "This week's work and the deadline" },
            { name: "questions", description: "Ask anything, no question is too small" },
            { name: "announcements", description: "Dates, rooms and changes" },
        ],
        messages: [
            { channel: "general", who: "me", body: INTRO },
            { channel: "announcements", who: "Maya Chen", body: "Friday's class moves to the lab. Same time." },
            { channel: "homework", who: "Maya Chen", body: "Problems 4 to 9 by Sunday night. Show your working, not just the answer." },
            { channel: "questions", who: "Sofia Alvarez", body: "For problem 6, do we assume no friction?" },
            { channel: "questions", who: "Liam Reed", body: "Yes, ignore friction for 6. Problem 8 is the one where it matters." },
        ],
        meeting: {
            title: "Doubts session",
            summary: ["What we covered", "Problem 6 assumes no friction; problem 8 does not.", "The test is on the 24th and covers chapters 3 and 4.", "Study groups can use the questions channel to arrange times.", "", "Action items", "Maya: post the chapter 4 summary", "Liam: put worked answers for 6 and 8 in Docs", "Dev: book a room for the study group"],
        },
        recap: { channel: "announcements", lines: ["Recap: Doubts session", "", "Problem 6 assumes no friction, problem 8 does not. The test is on the 24th, chapters 3 and 4.", "", "3 tasks added: Maya (chapter 4 summary), Liam (worked answers), Dev (book a room)."] },
        tasks: [
            { title: "Post the chapter 4 summary", status: "todo", who: "Maya Chen", dueInHours: 30, priority: "high" },
            { title: "Put worked answers for 6 and 8 in Docs", status: "in_progress", who: "Liam Reed", dueInHours: 20, priority: "medium" },
            { title: "Book a room for the study group", status: "todo", who: "Dev Patel", dueInHours: 44, priority: "low" },
            { title: "Hand in problems 4 to 9", status: "todo", who: "Sofia Alvarez", dueInHours: -8, priority: "high" },
            { title: "Share last year's practice paper", status: "done", who: "Maya Chen", dueInHours: null, priority: "low" },
        ],
        note: { title: "How this class works", body: "Where to ask questions:\nWhere homework is posted:\nHow late work is handled:\nWho to message for help:\n" },
    },

    friends: {
        name: "The Group Project (example)",
        cast: [person("maya", "Maya Chen", "Organiser"), person("dev", "Dev Patel", ""), person("sofia", "Sofia Alvarez", ""), person("liam", "Liam Reed", "")],
        channels: [
            { name: "general", description: "Everything that doesn't belong anywhere else" },
            { name: "plans", description: "Dates, places and who is coming" },
            { name: "project", description: "The thing we are actually making" },
            { name: "random", description: "Anything else" },
        ],
        messages: [
            { channel: "general", who: "me", body: INTRO },
            { channel: "plans", who: "Maya Chen", body: "Are we still on for Saturday? I can host." },
            { channel: "plans", who: "Dev Patel", body: "Saturday works. I'll bring the projector." },
            { channel: "project", who: "Sofia Alvarez", body: "Rough cut is done. It runs long by about four minutes." },
            { channel: "random", who: "Liam Reed", body: "Found a place that does late food near Maya's." },
        ],
        meeting: {
            title: "Saturday planning call",
            summary: ["Decisions", "Saturday at Maya's, 7pm.", "The cut needs to come down to twelve minutes.", "Everyone chips in for food.", "", "Action items", "Sofia: trim the cut to twelve minutes", "Dev: bring the projector", "Liam: book the late food place"],
        },
        recap: { channel: "plans", lines: ["Recap: Saturday planning call", "", "Saturday at Maya's, 7pm. The cut comes down to twelve minutes. Everyone chips in for food.", "", "3 tasks added: Sofia (trim the cut), Dev (projector), Liam (book the food)."] },
        tasks: [
            { title: "Trim the cut to twelve minutes", status: "in_progress", who: "Sofia Alvarez", dueInHours: 40, priority: "high" },
            { title: "Bring the projector", status: "todo", who: "Dev Patel", dueInHours: 44, priority: "medium" },
            { title: "Book the late food place", status: "todo", who: "Liam Reed", dueInHours: 30, priority: "low" },
            { title: "Send everyone the address", status: "done", who: "Maya Chen", dueInHours: null, priority: "low" },
        ],
        note: { title: "Who does what", body: "Organising:\nEditing:\nMusic:\nFood:\nMoney:\n" },
    },
}

/** The wizard passes whatever the person picked; anything unknown falls back to dispatch. */
export const demoSetFor = (kind?: string | null): DemoSet =>
    DEMO_SETS[(DEMO_KINDS as readonly string[]).includes(kind ?? "") ? (kind as DemoKind) : "dispatch"]

/** Templates in the sign-up wizard map onto the nearest example. */
export const DEMO_FOR_TEMPLATE: Record<string, DemoKind> = {
    agency: "agency",
    software: "software",
    startup: "software",
    support: "agency",
    remote: "software",
    friends: "friends",
    class: "class",
    dispatch: "dispatch",
}
