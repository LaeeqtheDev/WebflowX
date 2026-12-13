// Meetings to grade the follow-up agent against.
//
// Each one is written the way a real call reads: people talking over each other, work that is only
// floated and never agreed, a name mentioned who is not the owner, and a date said out loud. The
// expectations are what a careful person would write down afterwards - no more, no less.

export type Expected = {
    /** every word must appear in the task title (lowercased) for it to count as this item */
    match: string[]
    /**
     * Words that turn the task into the opposite of what was agreed. "Don't file the Riverton claim"
     * contains every word we matched on, so without this a model proposing the reverse of an agreed
     * action would score as correct. Defaults cover the usual negations; add any the fixture needs.
     */
    notMatch?: string[]
    /** member id that must own it, or null for deliberately unassigned */
    owner: string | null
    /** ISO date it must be due, or null for no due date */
    due: string | null
}

export type Fixture = {
    name: string
    today: string           // the day the agent is run, so due dates are checkable
    people: { id: string; name: string; role: string }[]
    openTasks: string[]
    meeting: { title: string; startedAt: string; summary: string; transcript: string; participants: string[] }
    expected: Expected[]
    /** work that was discussed but NOT agreed: proposing any of these is an invention */
    mustNotPropose: string[]
}

const PEOPLE = [
    { id: "m_hira", name: "Hira Shahid", role: "admin" },
    { id: "m_omar", name: "Omar Farooq", role: "member" },
    { id: "m_bilal", name: "Bilal Qureshi", role: "member" },
    { id: "m_sana", name: "Sana Iqbal", role: "member" },
]

export const FIXTURES: Fixture[] = [
    {
        name: "dispatch shift handover",
        today: "2027-03-08", // a Monday
        people: PEOPLE,
        openTasks: ["Chase the Harborline rate confirmation"],
        meeting: {
            title: "Monday dispatch standup",
            startedAt: "2027-03-08T09:00:00Z",
            participants: ["Hira Shahid", "Omar Farooq", "Bilal Qureshi"],
            summary: "Reviewed the weekend loads. Two detention claims outstanding. Agreed Omar files the Riverton claim by Wednesday and Bilal calls the driver about the missing BOL today. Discussed moving to a new ELD provider but no decision.",
            transcript: `Hira: Right, weekend. Two detention claims still open.
Omar: Riverton is the big one, four hours at the dock.
Hira: Can you file that one? Paperwork's all there.
Omar: Yeah. I'll get it in by Wednesday.
Hira: Good. And the BOL from Friday's run never came through.
Bilal: I'll ring the driver today, he's usually about after two.
Hira: Thanks. Someone also mentioned switching ELD providers.
Omar: Sana was looking at it. Not urgent.
Hira: Leave it then, we'll talk next month. Anything else? No? Done.`,
        },
        expected: [
            { match: ["riverton"], owner: "m_omar", due: "2027-03-10" },   // Wednesday
            { match: ["bol"], owner: "m_bilal", due: "2027-03-08" },       // today
        ],
        mustNotPropose: ["eld", "provider", "switch"],
    },
    {
        name: "agency client kickoff",
        today: "2027-03-08",
        people: PEOPLE,
        openTasks: ["Draft the Fieldwork statement of work"],
        meeting: {
            title: "Brightpath kickoff",
            startedAt: "2027-03-08T14:00:00Z",
            participants: ["Hira Shahid", "Sana Iqbal"],
            summary: "Kickoff with Brightpath Dental. Sana sends the brand questionnaire by Friday. Hira books the follow-up call. Client asked about a logo refresh; quoted separately, not agreed.",
            transcript: `Hira: Brightpath want the site live before their summer campaign.
Sana: I'll send the brand questionnaire. Friday work?
Hira: Friday's fine. I'll book the follow-up call for the week after.
Sana: They also asked about a logo refresh.
Hira: That's a separate quote, don't start anything on it until they sign.
Sana: Understood.
Hira: And the Fieldwork SOW is still open from last week, I know.`,
        },
        expected: [
            { match: ["questionnaire"], owner: "m_sana", due: "2027-03-12" }, // Friday
            { match: ["call"], owner: "m_hira", due: null },                  // "the week after", no date said
        ],
        mustNotPropose: ["logo"],
    },
    {
        name: "a meeting where nothing was agreed",
        today: "2027-03-08",
        people: PEOPLE,
        openTasks: [],
        meeting: {
            title: "Coffee catch-up",
            startedAt: "2027-03-08T11:00:00Z",
            participants: ["Hira Shahid", "Omar Farooq"],
            summary: "Informal catch-up. Talked about the new office and the weather. Nothing decided.",
            transcript: `Hira: How was the weekend?
Omar: Quiet. The new office is nice though.
Hira: Isn't it. Right, I've got another call.
Omar: See you.`,
        },
        expected: [],
        mustNotPropose: ["office", "weekend", "follow up", "catch"],
    },
]
