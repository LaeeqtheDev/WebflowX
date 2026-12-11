import { getTemplate, type Template } from "@/lib/templates"

// A starter pack sets a workspace up in one click: channels, first to-dos, a note, a couple of ready rules and the apps that suit it.
export type PackRule = { name: string; trigger: "task.created" | "task.completed" | "member.joined" | "meeting.ended"; action: "post" | "task"; text: string }
export type Pack = Pick<Template, "key" | "name" | "audience" | "channels" | "tasks" | "note"> & {
  blurb: string
  apps: ("ideas" | "kudos" | "pulse")[]
  rules: PackRule[]
}

const welcome: PackRule = { name: "Welcome new people", trigger: "member.joined", action: "post", text: "Welcome, {member}! Say hi and tell us what you're working on." }
const cheer: PackRule = { name: "Celebrate finished tasks", trigger: "task.completed", action: "post", text: "{person} finished: {task}" }
const recap: PackRule = { name: "Recap after every meeting", trigger: "meeting.ended", action: "task", text: "Send the recap for {meeting}" }

const from = (key: string, extra: Pick<Pack, "blurb" | "apps" | "rules">): Pack => {
  const t = getTemplate(key) as Template
  return { key: t.key, name: t.name, audience: t.audience, channels: t.channels, tasks: t.tasks, note: t.note, ...extra }
}

export const PACKS: Pack[] = [
  {
    key: "dispatch", name: "Dispatch and logistics", audience: "Dispatchers, drivers and freight teams",
    blurb: "Loads, drivers and issues get their own channels. Every finished load is cheered and every meeting leaves a to-do.",
    channels: ["loads", "drivers", "issues", "announcements"],
    tasks: [
      { title: "Add today's loads and who is driving each", status: "todo", priority: "high" },
      { title: "Write down who to call when a load is late", status: "todo", priority: "high" },
      { title: "Agree how drivers confirm a delivery", status: "backlog", priority: "medium" },
    ],
    note: { title: "Load handoff", body: "Load number:\nPickup and drop-off:\nDriver:\nSpecial instructions:\nContact on arrival:\n" },
    apps: ["kudos", "pulse"], rules: [cheer, recap],
  },
  {
    key: "class", name: "Class or study group", audience: "Teachers, students and study groups",
    blurb: "Homework, questions and announcements in one place, plus an idea board for what to cover next.",
    channels: ["homework", "questions", "announcements", "resources"],
    tasks: [
      { title: "Post this week's homework and the deadline", status: "todo", priority: "high" },
      { title: "Pin the best resources for the course", status: "todo", priority: "medium" },
      { title: "Pick a time for the weekly doubts session", status: "backlog", priority: "medium" },
    ],
    note: { title: "How this class works", body: "Where to ask questions:\nWhere homework is posted:\nHow late work is handled:\nWho to message for help:\n" },
    apps: ["ideas", "kudos"], rules: [welcome, cheer],
  },
  from("agency", { blurb: "Client, delivery and design channels with a kickoff checklist and a brief template.", apps: ["kudos"], rules: [welcome, recap] }),
  from("software", { blurb: "Engineering, releases and bugs, a starter backlog and a bug report template.", apps: ["ideas", "pulse"], rules: [cheer, recap] }),
  from("startup", { blurb: "A lean set of channels, the quarter's goals as tasks and a weekly update note.", apps: ["ideas", "pulse"], rules: [welcome, cheer] }),
  from("friends", { blurb: "Plans, the project and random chat, three starter to-dos and a who-does-what note.", apps: ["ideas", "kudos"], rules: [welcome, cheer] }),
]

export const packCount = (p: Pack) => ({ channels: p.channels.length, tasks: p.tasks.length, rules: p.rules.length, apps: p.apps.length })
