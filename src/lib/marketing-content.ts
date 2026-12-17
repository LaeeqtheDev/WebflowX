/**
 * Copy for the public marketing pages. Every claim here must match what the product does today
 * (see FAQ and pricing). Do not add compliance certifications, uptime guarantees or integrations
 * that do not exist.
 */

export type Faq = { q: string; a: string }
export type Section = { title: string; body: string; points?: string[] }
export type Page = {
  slug: string
  /** short name used in links and breadcrumbs */
  name: string
  title: string
  description: string
  h1: string
  lead: string
  sections: Section[]
  faqs: Faq[]
  related: string[]
}

export const PLANS = [
  { name: "Free", price: "0", blurb: "Up to 10 members and 5 channels, full message history." },
  { name: "Startup", price: "49", blurb: "Per workspace per month. API keys, incoming webhooks and 5 guests." },
  { name: "Growth", price: "129", blurb: "Per workspace per month. Outgoing webhooks, GitHub connection, required two-step verification." },
  { name: "Enterprise", price: "399", blurb: "Per workspace per month. Up to 500 members in a workspace, 25 workspaces, 250 GB of storage." },
  { name: "Custom", price: "", blurb: "For more than 500 people, or limits of your own. We agree the price and the limits with you." },
] as const

export const FEATURES: Page[] = [
  {
    slug: "team-chat",
    name: "Team chat",
    title: "Team chat with channels, threads and direct messages",
    description: "Channels, threads, direct messages, reactions and file sharing in one workspace, with roles and locked channels. Flat workspace pricing, not per seat.",
    h1: "Team chat that sits next to your work",
    lead: "Public and locked channels, threads, direct messages, reactions and file sharing, in the same workspace as your tasks, pages and meetings.",
    sections: [
      { title: "Conversations", body: "Talk in channels, reply in threads and message people directly. Mentions, thread replies and direct messages can notify you by email or push if you have not already read them.", points: ["Channels, threads and direct messages", "Attach files and images to messages", "Per-member notification settings"] },
      { title: "Control who sees what", body: "Lock a channel to the people you add, or make it read-only for announcements. Direct messages are visible only to the people in them.", points: ["Locked and read-only channels", "Guests only see the channels you add them to", "Invite links that expire or can be switched off"] },
      { title: "History", body: "Every plan, including Free, keeps and shows full message history." },
    ],
    faqs: [
      { q: "Can I share files in chat?", a: "Yes. Attach files and images to messages. Uploads are checked for type and size, and each workspace has a storage cap that depends on its plan." },
      { q: "Can clients join without seeing everything?", a: "Yes. Guests only see the channels you add them to and cannot open tasks, notes, documents, meetings or direct messages." },
    ],
    related: ["tasks", "meetings", "permissions"],
  },
  {
    slug: "tasks",
    name: "Tasks",
    title: "Task management inside your team workspace",
    description: "Assign tasks, comment, set due dates and track work in the same place as your chat and docs. Email reminders for almost-due tasks.",
    h1: "Tasks, without leaving the conversation",
    lead: "Create and assign tasks, discuss them in comments and get reminded before they are due, in the same workspace where the conversation happens.",
    sections: [
      { title: "Plan and assign", body: "Create tasks, assign them to teammates and keep comments on the task itself so the context stays attached.", points: ["Assignees and due dates", "Task comments", "Notifications for assignments and almost-due tasks"] },
      { title: "Connect to other tools", body: "From the Startup plan, API keys and incoming webhooks let scripts and tools create tasks and read channels and tasks. Zapier and Make connect through the API and webhooks." },
    ],
    faqs: [
      { q: "Can tools create tasks automatically?", a: "Yes. From the Startup plan you can create API keys and incoming webhooks that create tasks and post messages." },
      { q: "Will I be reminded about due tasks?", a: "WebflowX emails you about task assignments, task comments and tasks that are almost due, but only if you have not already read them. Each member can switch this off." },
    ],
    related: ["team-chat", "calendar", "docs-and-databases"],
  },
  {
    slug: "docs-and-databases",
    name: "Docs, spreadsheets and databases",
    title: "Real-time docs, spreadsheets and databases for teams",
    description: "Write pages, spreadsheets and databases together in real time inside your team workspace. Plan limits per workspace, no per-seat fees.",
    h1: "Pages, spreadsheets and databases your team edits together",
    lead: "Write and edit pages, spreadsheets and databases with your team in real time, next to the chat and tasks that refer to them.",
    sections: [
      { title: "Edit together", body: "Collaborative pages and spreadsheets update live for everyone who has them open, so there is one current version.", points: ["Real-time collaborative pages", "Spreadsheets and databases", "Personal notes that stay private"] },
      { title: "Limits are per workspace", body: "Plans set limits on notes, pages and database rows per workspace. Enterprise allows 2,000 pages and 250,000 database rows; Custom lifts them by agreement." },
    ],
    faqs: [
      { q: "Are personal notes visible to admins?", a: "Workspace exports leave out other people's personal notes, direct messages and channels the exporter cannot open." },
    ],
    related: ["tasks", "team-chat", "meetings"],
  },
  {
    slug: "meetings",
    name: "Video meetings",
    title: "Video meetings with live transcripts and AI summaries",
    description: "Host video meetings in your workspace, follow a live transcript and get an AI summary with action items and decisions afterwards.",
    h1: "Meetings that end with a written summary",
    lead: "Host video meetings inside your workspace, follow a live transcript and get an AI summary with key points, decisions and action items.",
    sections: [
      { title: "Scheduled, instant and one-to-one", body: "Moderators schedule or start workspace meetings. Members can start one-to-one calls from a direct message, which are capped at 15 minutes.", points: ["Scheduled and instant meetings", "One-to-one calls from direct messages", "Invitations arrive as notifications"] },
      { title: "Transcripts and summaries", body: "A live transcript runs during the meeting and an AI summary is available afterwards. The number of meetings and summaries per month depends on your plan." },
    ],
    faqs: [
      { q: "Who can start a meeting?", a: "Workspace meetings are started and scheduled by moderators and above, or by members who have been given that permission. Members can start one-to-one calls from a direct message." },
      { q: "Are meetings metered?", a: "Yes. Meetings and AI summaries are limited per workspace per month on each plan, because they have real per-use cost." },
    ],
    related: ["calendar", "tasks", "team-chat"],
  },
  {
    slug: "calendar",
    name: "Calendar",
    title: "Team calendar for meetings and due dates",
    description: "See scheduled meetings and task due dates in one calendar inside your team workspace.",
    h1: "One calendar for meetings and deadlines",
    lead: "Scheduled meetings and task due dates appear in one place, so the team can see what is coming up.",
    sections: [
      { title: "What you see", body: "Meetings you are invited to and tasks with due dates show on the workspace calendar.", points: ["Scheduled meetings", "Task due dates"] },
    ],
    faqs: [
      { q: "Can I schedule a meeting from the calendar view?", a: "Meetings are scheduled from the Meetings page by anyone allowed to start them; they then appear on the calendar." },
    ],
    related: ["meetings", "tasks"],
  },
  {
    slug: "permissions",
    name: "Roles and permissions",
    title: "Roles, permissions and audit log for team workspaces",
    description: "Four built-in roles, custom roles from 14 permissions, locked channels, guests and an audit log of admin actions. Enforced on the server.",
    h1: "Roles and permissions enforced on the server",
    lead: "Owner, admin, moderator and member roles, custom roles built from 14 permissions, and an audit log of admin actions.",
    sections: [
      { title: "Roles", body: "Four built-in roles plus custom roles. Permissions are checked on the server, not only hidden in the interface.", points: ["Owner, admin, moderator, member", "Custom roles from 14 permissions", "Ownership transfer"] },
      { title: "Accounts", body: "Anyone can add an authenticator app for two-step verification. On Growth and Enterprise, owners and admins can require it for everyone in the workspace." },
      { title: "Accountability", body: "Review an audit log of admin actions, and export your data. Owners and admins can export the workspace." },
    ],
    faqs: [
      { q: "Can I require two-step verification?", a: "Yes, on Growth and Enterprise, owners and admins can require it for everyone in the workspace." },
      { q: "Is there an audit log?", a: "Yes. Admin actions are recorded in an audit log that owners and admins can review." },
    ],
    related: ["team-chat", "meetings"],
  },
]

export const USE_CASES: Page[] = [
  {
    slug: "agencies",
    name: "Agencies",
    title: "Team workspace for agencies and client work",
    description: "Run client projects with shared channels, guests, tasks and meeting summaries in one workspace. Flat pricing instead of per-seat fees.",
    h1: "A workspace for agencies and their clients",
    lead: "WebflowX is built by North Foundry, an agency. Give each client a channel, invite them as guests and keep tasks, files and meeting notes in the same place.",
    sections: [
      { title: "Clients without the clutter", body: "Guests only see the channels you add them to. They cannot open tasks, notes, documents, meetings or direct messages. Startup includes 5 guests, Growth 25, Enterprise no limit." },
      { title: "Fewer tools to pay for", body: "Plans are priced per workspace, so adding a designer or contractor does not change the bill until you reach the member limit of your plan." },
    ],
    faqs: [{ q: "Can clients see internal channels?", a: "No. Guests only see channels you add them to." }],
    related: ["startups", "remote-teams"],
  },
  {
    slug: "software-teams",
    name: "Software teams",
    title: "Team workspace for software and product teams",
    description: "Chat, tasks, docs and meetings in one workspace for engineering and product teams, with AI agents that turn bug reports and calls into assigned work.",
    h1: "One place for engineering, product and everything in between",
    lead: "Keep the bug report, the planning call and the decision in the same workspace as the work, so nothing has to be chased twice. One flat price for the whole team, not per seat.",
    sections: [
      { title: "Bugs get an owner", body: "Ask in a channel and the triage agent turns a request into a task with an owner and replies in the thread. Nothing scrolls away. Agents suggest first and people approve; switch one to act on its own when you trust it." },
      { title: "Calls become tickets", body: "Meetings can be transcribed and summarised. The follow-up agent proposes tasks with owners and due dates, instead of someone rewriting notes by hand." },
      { title: "Decisions stay findable", body: "Specs, pages and databases sit next to the conversation. Ask @agent about a past decision and it answers and says where it found it." },
      { title: "Connect your tools", body: "Pushes, pull requests, issues, releases and failed builds can post into a channel with the GitHub connection on Growth. API keys and webhooks are on Startup and up." },
    ],
    faqs: [
      { q: "Does this replace our issue tracker?", a: "It covers tasks, boards, docs and chat for small teams. If you rely on a dedicated tracker's workflows, run WebflowX alongside it and use the GitHub connection to see activity in channels." },
      { q: "How does the AI decide who gets a task?", a: "By default the agents suggest and a person approves; you can let one act on its own once you trust it. Direct messages are never read by agents." },
    ],
    related: ["startups", "remote-teams"],
  },
  {
    slug: "startups",
    name: "Startups",
    title: "Team chat, tasks and docs for startups",
    description: "Replace several subscriptions with one workspace for chat, tasks, docs and meetings. Start free, upgrade per workspace.",
    h1: "One workspace for a small, fast team",
    lead: "Start on the Free plan with up to 10 members and 5 channels. Move to Startup at $49 per month for the workspace when you need more room.",
    sections: [
      { title: "Start free", body: "Chat, tasks, pages and meetings are available from the start, with limits that grow as you upgrade." },
      { title: "Grow without per-seat math", body: "Pricing is per workspace: Free $0, Startup $49, Growth $129, Enterprise $399 per month." },
    ],
    faqs: [{ q: "What does the Free plan include?", a: "Up to 10 members and 5 channels, with full message history." }],
    related: ["agencies", "remote-teams"],
  },
  {
    slug: "remote-teams",
    name: "Remote teams",
    title: "Workspace for remote and distributed teams",
    description: "Async-friendly chat, tasks and docs with video meetings, live transcripts and AI summaries for teams across time zones.",
    h1: "Stay in sync across time zones",
    lead: "Threads and notifications keep conversations moving without everyone online at once, and meeting summaries give people who missed the call the decisions and action items.",
    sections: [
      { title: "Catch up quickly", body: "Meeting transcripts and AI summaries list key points, decisions and action items." },
      { title: "Notify on your terms", body: "Email and push notifications are sent only for items you have not already read, and each member can switch them off." },
    ],
    faqs: [{ q: "Does it work on mobile?", a: "Yes. There is a mobile layout and you can install it to your home screen. Native mobile apps are not available yet." }],
    related: ["startups", "agencies"],
  },
  {
    slug: "logistics-and-dispatch",
    name: "Logistics and dispatch",
    title: "Team workspace for logistics and truck dispatch teams",
    description: "Keep dispatchers, drivers and the office in one workspace: a channel per lane or customer, clear to-dos, and written summaries of calls.",
    h1: "One place for dispatch, drivers and the office",
    lead: "Loads change by the hour. WebflowX keeps the conversation, the to-do and who owns it together, so a shift change does not lose the details.",
    sections: [
      { title: "A channel for each job", body: "Set up channels by lane, customer or shift. Private channels keep rates and office talk away from people who do not need them." },
      { title: "To-dos from what people say", body: "When someone asks for something in chat or agrees to it in a meeting, an AI agent can turn it into a task with an owner. You choose which agents run and where." },
      { title: "Works on the phone", body: "Open it in the phone browser and add it to the home screen. There are no native mobile apps yet." },
    ],
    faqs: [{ q: "Is this a transport management system?", a: "No. WebflowX is where your team talks, tracks to-dos and writes things down. It does not book loads, track trucks or handle driver hours." }],
    related: ["non-technical-teams", "remote-teams"],
  },
  {
    slug: "non-technical-teams",
    name: "Owners and managers",
    title: "A simple team app for owners and managers",
    description: "Team messages, to-do lists, shared files and video calls in one place, with AI helpers that write the notes. No technical knowledge needed.",
    h1: "Run your team without the tech talk",
    lead: "If your team's work is spread across group chats, notebooks and memory, WebflowX puts it in one place and writes the follow-ups for you.",
    sections: [
      { title: "See who is doing what", body: "Every to-do has a person and a date, so you can check progress without asking around." },
      { title: "Miss a meeting, still know what happened", body: "Meetings can be written down as people talk, with a short summary of what was decided and what happens next. AI can make mistakes, so check anything important." },
      { title: "Start free", body: "Free for up to 10 people with no bank card. Send your team a link to join." },
    ],
    faqs: [{ q: "Do I need someone technical to set it up?", a: "No. You create your team space, send a link, and choose which helpers to turn on." }],
    related: ["logistics-and-dispatch", "startups"],
  },
  {
    slug: "friends-and-communities",
    name: "Friend groups and student projects",
    title: "Leave Discord for a space that gets your project done",
    description: "Move your friend group or student team from Discord to WebflowX: chat, to-dos with owners, shared pages and meetings in one place. Ages 13 and up.",
    h1: "Leave the endless scroll. Move your crew here.",
    lead: "Making a game, a channel or a class project? Bring your friends from Discord to one place where you chat, give out jobs and actually finish things.",
    sections: [
      { title: "Move in one evening", body: "You don't need anyone technical.", points: ["Create your space and pick the Friends and projects template.", "Copy the invite link and post it in your Discord.", "Turn your open plans into to-dos, each with one name and a date.", "Agree a day when new plans only go in WebflowX."] },
      { title: "Chat that turns into work", body: "Channels, threads and direct messages sit next to your to-dos and shared pages. Turn a message into a task so it doesn't get buried." },
      { title: "Help when you're stuck", body: "Press Help me do this on a to-do for simple steps and a first draft. AI can be wrong, so check it." },
      { title: "What free includes", body: "Up to 10 people and 5 channels, with 3 meetings a month and 25 AI helper jobs in your first two weeks, then 5 a month. Your full message history is kept. No bank card needed." },
    ],
    faqs: [
      { q: "Can I bring my Discord messages with me?", a: "Yes, channel history can come across. Export each channel as JSON with the free DiscordChatExporter tool, then upload it in Settings › Import. Messages are posted under the person running the import, with the original author and time at the top. Files, voice chats and private channels are not included." },
      { q: "Are there voice channels?", a: "There are no always-on voice channels. You start a video meeting when you want to talk." },
      { q: "How old do I need to be?", a: "WebflowX is not for children under 13." },
    ],
    related: ["startups", "remote-teams"],
  },
]

export type Compare = Page & { vendor: string; rows: [string, string, string][] }

const note = "Competitor products change. Check each vendor's own site for its current plans and features."

export const COMPARISONS: Compare[] = [
  {
    slug: "slack-alternative",
    name: "WebflowX vs Slack",
    vendor: "Slack",
    title: "Slack alternative with built-in tasks, docs and meetings",
    description: "How WebflowX compares with Slack for teams that want chat, tasks, docs and meetings in one workspace with flat workspace pricing.",
    h1: "WebflowX vs Slack",
    lead: "Slack is a team messaging product. WebflowX adds tasks, pages, databases and meetings with AI summaries to the same workspace and prices per workspace.",
    rows: [
      ["Core idea", "Team messaging", "Chat, tasks, docs and meetings in one workspace"],
      ["Pricing model", "Priced per user", "Priced per workspace: $0, $49, $129, $399 per month"],
      ["Tasks and pages", "Typically via other apps", "Built in"],
      ["Video meetings", "Calls and huddles", "Meetings with live transcript and AI summary, metered per plan"],
      ["Ecosystem", "Large app directory", "API keys, webhooks, GitHub connection; Zapier and Make via API"],
    ],
    sections: [
      { title: "Where WebflowX fits", body: "Choose WebflowX if you want fewer tools and a flat price per workspace. Choose Slack if you depend on its large app directory or are already deeply invested in it. Owners and admins can import channels from a Slack export (Settings › Import)." },
      { title: "A note on accuracy", body: note },
    ],
    faqs: [{ q: "Can I import my Slack history?", a: "Yes. Owners and admins can import channels from a Slack export (Settings › Import). Imported messages are posted by the person running the import, with the original author and time shown at the top of each message." }],
    related: ["notion-alternative", "clickup-alternative"],
  },
  {
    slug: "notion-alternative",
    name: "WebflowX vs Notion",
    vendor: "Notion",
    title: "Notion alternative with team chat and meetings",
    description: "How WebflowX compares with Notion for teams that want docs and databases next to chat, tasks and video meetings.",
    h1: "WebflowX vs Notion",
    lead: "Notion is a documents and databases tool. WebflowX includes pages, spreadsheets and databases, and puts team chat, tasks and meetings in the same workspace.",
    rows: [
      ["Core idea", "Docs and databases", "Chat, tasks, docs and meetings in one workspace"],
      ["Pricing model", "Priced per user", "Priced per workspace: $0, $49, $129, $399 per month"],
      ["Team chat", "Comments and mentions on pages", "Channels, threads and direct messages"],
      ["Video meetings", "Not the main focus", "Built in with live transcript and AI summary"],
      ["Maturity of docs", "Very mature", "Real-time pages, spreadsheets and databases; younger product"],
    ],
    sections: [
      { title: "Where WebflowX fits", body: "Choose WebflowX if conversation and meetings are as important to your team as documents. Choose Notion if long-form documentation and wikis are your main need. WebflowX does not yet have importers from Notion." },
      { title: "A note on accuracy", body: note },
    ],
    faqs: [{ q: "Can I import from Notion?", a: "Yes. Owners and admins can import pages from a Notion export (Settings › Import)." }],
    related: ["slack-alternative", "clickup-alternative"],
  },
  {
    slug: "clickup-alternative",
    name: "WebflowX vs ClickUp",
    vendor: "ClickUp",
    title: "ClickUp alternative with chat and video meetings",
    description: "How WebflowX compares with ClickUp for teams that want tasks together with team chat, docs and meetings under flat workspace pricing.",
    h1: "WebflowX vs ClickUp",
    lead: "ClickUp is a project management product with many views and features. WebflowX is simpler on tasks and stronger on conversation, with chat and meetings built in.",
    rows: [
      ["Core idea", "Project management", "Chat, tasks, docs and meetings in one workspace"],
      ["Pricing model", "Priced per user", "Priced per workspace: $0, $49, $129, $399 per month"],
      ["Task depth", "Extensive project features", "Assignees, due dates, comments, reminders"],
      ["Team chat", "Available", "Channels, threads and direct messages at the center"],
      ["Video meetings", "Available", "Live transcript and AI summary with action items"],
    ],
    sections: [
      { title: "Where WebflowX fits", body: "Choose WebflowX for a lighter task tool tied closely to conversation. Choose ClickUp if you need advanced project management views and reporting." },
      { title: "A note on accuracy", body: note },
    ],
    faqs: [{ q: "Does WebflowX have Gantt charts?", a: "No. Tasks have assignees, due dates and comments; advanced project views are not available." }],
    related: ["slack-alternative", "notion-alternative"],
  },
  {
    slug: "discord-alternative",
    name: "WebflowX vs Discord",
    vendor: "Discord",
    title: "Discord alternative for friend groups with projects to finish",
    description: "An honest WebflowX and Discord comparison for friend groups and student teams that want to-dos, shared pages and meetings next to their chat.",
    h1: "WebflowX vs Discord",
    lead: "Discord is great for hanging out. If your group is trying to build something, WebflowX keeps the chat, the jobs and the notes in one place.",
    rows: [
      ["Made for", "Communities and hanging out", "Small teams getting work done"],
      ["To-dos with owners and dates", "Typically through bots or other apps", "Built in"],
      ["Shared pages and databases", "Typically through other apps", "Built in"],
      ["Voice and video", "Voice channels you can drop into", "Video meetings you start, 5 a month on Free"],
      ["Free size", "Built for large servers", "Up to 10 people and 5 channels"],
      ["Free message history", "Kept", "Kept in full"],
    ],
    sections: [
      { title: "When to switch", body: "Switch if plans keep getting lost in chat, nobody knows who is doing what, or your group is working towards a deadline. Stay on Discord if you mainly want open voice rooms or a large public community." },
      { title: "How to move", body: "Create your space, share the invite link in your server and move your open plans into to-dos. Owners and admins can also import channel history from a DiscordChatExporter export (Settings › Import)." },
      { title: "A note on accuracy", body: note },
    ],
    faqs: [
      { q: "Can I import my Discord server?", a: "Channel history, yes: export channels as JSON with the free DiscordChatExporter tool and upload them in Settings › Import. WebflowX does not connect to Discord live, so it is a one-time copy." },
      { q: "How old do I need to be?", a: "WebflowX is not for children under 13." },
    ],
    related: ["slack-alternative", "notion-alternative"],
  },
]

export const SITE_FAQS: Faq[] = [
  { q: "How much does WebflowX cost?", a: "There are four plans per workspace per month: Free ($0), Startup ($49), Growth ($129) and Enterprise ($399). Above 500 people there is a Custom plan, priced with you." },
  { q: "Is pricing per seat?", a: "No. Plans are priced per workspace, with member limits that rise with the plan." },
  { q: "Is there a WebflowX mobile app?", a: "Not in the app stores yet. WebflowX works in a phone's browser and can be installed to the home screen as an app with push notifications." },
  { q: "Where is WebflowX data stored?", a: "In one deployment in the United States (US East). Choosing a region isn't available yet." },
  { q: "Does WebflowX support video calls?", a: "Yes. Host meetings in your workspace, follow a live transcript and get an AI summary with action items afterwards." },
  { q: "Can I export my data?", a: "Yes. Anyone can download their own data, and owners and admins can export the workspace." },
  { q: "What can WebflowX's AI agents do?", a: "Four things, each switched on by an admin: turn a meeting's action items into tasks, turn requests in chosen channels into tasks, post a daily standup, and answer @agent questions in chat from your workspace's messages, tasks and meetings." },
  { q: "Can the AI agents see everything in my workspace?", a: "No. @agent only searches the channels, tasks and meetings the person asking can open, and never direct messages. Agents act with the permissions of the person asking or the admin who switched them on, and they can be set to suggest work for approval instead of acting on their own." },
]

export type ChangelogEntry = { date: string; title: string; points: string[] }

/** Newest first. Only list things that shipped. */
export const CHANGELOG: ChangelogEntry[] = [
  {
    date: "2026-12-17",
    title: "Voice calls in direct messages",
    points: [
      "Every direct message now has a voice call between the two of you: audio only, nothing recorded.",
      "Starting a call notifies the other person, and the minutes come out of the same monthly voice allowance as channel rooms.",
    ],
  },
  {
    date: "2026-12-20",
    title: "Enterprise now has real numbers, and a new Custom plan above it",
    points: [
      "Enterprise is no longer unlimited: up to 500 people per workspace and 25 workspaces, 200 channels, 2,000 pages, 250,000 database rows and 250 GB of storage.",
      "Everything metered stays as it was on Enterprise: 200 meetings, 150 AI summaries, 1,000 agent runs, 50,000 voice minutes and 10,000 caption minutes a month.",
      "A Custom plan sits above it for teams bigger than 500 people, or anyone who needs limits of their own. It is not sold through checkout: we agree the limits and the price with you.",
    ],
  },
  {
    date: "2026-12-21",
    title: "A status page, and repeating tasks that keep their hour",
    points: [
      "There is a status page at /status that checks, as you open it, whether the app and the database behind it are working.",
      "Repeating tasks now remember the timezone they were set in, so \"every Monday at 9\" stays at 9 when the clocks change. Rules saved before this keep working as they did.",
    ],
  },
  {
    date: "2026-12-19",
    title: "New prices, and better control of who can do what",
    points: [
      "Startup is now $49 a month, Growth $129 and Enterprise $399. Yearly billing still gives two months free, and nobody on a paid plan changes until their next renewal.",
      "Ranks of your own: name a rank, say whether it sits at member or moderator level, and tick exactly what it can do, now grouped by channels, people, content, meetings and workspace.",
      "Members settings now lets an admin change someone's rank or remove them without leaving the page, with search and filters.",
      "The access report says in words what each person can actually do, instead of counting permissions.",
    ],
  },
  {
    date: "2026-12-18",
    title: "New prices, and limits that match what things cost",
    points: [
      "Startup is now $39 a month, Growth $99 and Enterprise $299. Yearly billing still gives two months free. Member limits are unchanged: 75, 150 and unlimited.",
      "Video meetings and live captions now have limits that match what they cost us to run, and the writing assistant has a monthly allowance on every plan.",
      "Nothing changes for anyone already on a paid plan until their next renewal.",
    ],
  },
  {
    date: "2026-12-17",
    title: "Clearer Free plan, and customer stories",
    points: [
      "The Free plan is now for small teams: up to 10 people, 3 meetings a month of up to 40 minutes with 5 people, and 5 AI helper jobs for the whole workspace. Full message history stays.",
      "Video meetings now have a length and a size by plan: 40 minutes and 5 people on Free, 3 hours and 20 people on Startup, 5 hours and 60 people on Growth.",
      "Live captions now have a monthly allowance by plan, because transcription is billed by the minute.",
      "Four customer stories published, with the before and after each team gave us.",
    ],
  },
  {
    date: "2026-12-16",
    title: "One-click apps and smarter Insights",
    points: [
      "The Apps page is now a one-click store: add an Idea board, a Kudos wall or a weekly Team pulse to your workspace.",
      "Insights now explains what your activity means: when your team is busiest, how long tasks take, who has the most open work and which channels have gone quiet.",
      "Zapier, Make, GitHub and developer tools moved to Settings, Integrations.",
    ],
  },
  {
    date: "2026-12-15",
    title: "Repeating tasks, checklists, polls and announcements",
    points: [
      "Make a task repeat every day, week or month, with a checklist that comes along each time.",
      "Add checklists to any task, post polls in a channel, and send announcements that show who has read them.",
    ],
  },
  {
    date: "2026-12-14",
    title: "Your own automation rules and Discord import",
    points: [
      "On the Agents page, make rules like \"when a task is completed, post in #general\" or \"when a meeting ends, add a recap to-do\", or start from a ready-made one.",
      "Every plan includes rules: 3 on Free, 15 on Startup, 50 on Growth and 200 on Enterprise.",
      "Import channel history from Discord (DiscordChatExporter JSON) next to Slack and Notion.",
    ],
  },
  {
    date: "2026-12-13",
    title: "Voice rooms in every channel",
    points: [
      "Drop into a voice room inside any channel: audio only, up to 25 people, nothing recorded.",
      "Every plan includes monthly voice minutes: 600 on Free, 6,000 on Startup, 30,000 on Growth and 150,000 on Enterprise.",
    ],
  },
  {
    date: "2026-12-12",
    title: "AI help that grows with your team, yearly pricing and demos",
    points: [
      "Agent runs now grow with the group: every person you add brings a few more each month.",
      "Yearly billing (2 months free) is now on the pricing page, and upgrade prompts say what the next plan adds.",
      "You can book a demo for Growth and Enterprise.",
    ],
  },
  {
    date: "2026-12-05",
    title: "Help me do this",
    points: [
      "Open a task and press Help me do this for plain steps and a first draft. Only you see the answer, and it counts as one agent run.",
      "A new starter template and page for friend groups, student projects and small communities.",
      "A WebflowX and Discord comparison for groups thinking of moving.",
      "Free workspaces now fit up to 50 people (Startup 75, Growth 150) and keep full message history.",
    ],
  },
  {
    date: "2026-10-10",
    title: "Better on a weak connection",
    points: [
      "A banner tells you when WebflowX can't be reached, and when it's back.",
      "Sending shows what's happening: Sending, upload progress, and a note when your connection is the reason it's slow.",
      "Uploads that stall are stopped and retried, with a Retry button if they still fail.",
      "What you're typing in a channel, thread or direct message is saved on your device and comes back after a refresh or a crash. It's removed when you sign out.",
      "A data saver option (Appearance) skips profile photos, waits to load images and turns off animation. It turns on by itself when your browser asks for less data or the connection is very slow.",
      "If a page can't be reached, an offline page replaces the browser's error screen.",
    ],
  },
  {
    date: "2026-10-10",
    title: "More themes and an Appearance panel",
    points: [
      "Seven themes: Sand and Snow (light), Plum, Ash, Midnight, Forest and Onyx (dark), or sync with your computer.",
      "Eight accent colors that recolor buttons, links and highlights across the app.",
      "Cozy or compact message display, four text sizes and a reduced-motion switch.",
      "Your choices are saved to your account and follow you to any device.",
    ],
  },
  {
    date: "2026-10-10",
    title: "A guided tour, templates and six languages for setup",
    points: [
      "New workspaces get an optional practice tour: send a message, use / for AI, turn a message into a task, write a page and run a meeting. At the end you choose what to keep.",
      "Start from a template (agency, software team, support, startup, remote team) to get its channels, starter tasks and a note.",
      "Setup and the tour are available in English, Spanish, French, German, Portuguese and Hindi. The rest of the app is English for now.",
      "New Trust, DPA and Subprocessors pages, and an explanation on the pricing page of why meetings and AI summaries have monthly caps.",
    ],
  },
  {
    date: "2026-10-10",
    title: "Messages stay when someone leaves",
    points: [
      "When a person leaves or is removed, their channel messages and reactions now stay, shown as a former member.",
      "Free plan: kept for 90 days, then erased. Paid plans keep full history, so they stay.",
      "Direct messages are still removed when a person leaves.",
    ],
  },
  {
    date: "2026-10-09",
    title: "Importers, audit log search and a faster public site",
    points: [
      "Import Slack export channels and Notion export pages into a workspace (Settings, Import).",
      "Audit log: search by person, action or detail, export to CSV, and see the last 500 entries.",
      "Public pages (features, use cases, comparisons, security) are served as static pages.",
      "Stricter Content-Security-Policy on the signed-in app.",
      "Sign-in code emails are rate limited per mailbox.",
    ],
  },
  {
    date: "2026-10-08",
    title: "Meetings: who can start them, and one-to-one calls",
    points: [
      "Workspace meetings are started and scheduled by moderators and above, or by members given that permission.",
      "Members can start a one-to-one call from a direct message. These end after 15 minutes.",
      "Schedule meetings ahead, invite people, and delete or cancel a meeting.",
      "Meeting invitations arrive as notifications.",
    ],
  },
  {
    date: "2026-10-07",
    title: "Speed",
    points: [
      "Visited pages are kept in the browser for a short time so moving between sections feels instant.",
      "The editor, renderer and thread views load in the background when the browser is idle.",
      "A jump-to-latest button in channels.",
    ],
  },
]

export type CaseStudy = {
  slug: string
  name: string
  title: string
  description: string
  client: string
  summary: string
  challenge: string
  approach: string
  /** Real, checkable outcomes only. Do not add a number you cannot show evidence for. */
  results: string[]
  /**
   * Before and after, as the team themselves estimated it. Keep their ranges: rounding a range into a
   * single number invents precision nobody measured. Every page that shows these says whose estimate it is.
   */
  metrics?: { label: string; before: string; after: string }[]
  /** The one line worth putting on the landing page. Short enough to read at a glance. */
  headline?: { stat: string; label: string }
  published: string
}

/**
 * Add a case study here only after the client has approved the text and every figure is real.
 * Until there is at least one entry, /case-studies is marked noindex and left out of the sitemap.
 */
export const CASE_STUDIES: CaseStudy[] = [
  {
    slug: "routelane",
    name: "Routelane LLC",
    client: "Routelane LLC · Freight and dispatch operations",
    title: "How Routelane keeps dispatch and billing on the same page",
    description: "A truck dispatch team moved shift handovers, exception logs and load follow-ups out of scattered chat threads into one workspace.",
    summary: "Routelane runs freight dispatch around the clock. Status updates used to live in chat threads and spreadsheets, so details went missing between the night and the day shift.",
    challenge: "Dispatchers worked inside fragmented messaging channels while SOPs and rate and route checklists sat in separate documents. When a load ran late or a pickup moved, the context was lost between shifts, which meant missed check-ins, slow customer updates and billing delays when proof of delivery or detention details were not captured straight away.",
    approach: "Operational coordination moved into WebflowX, so live discussion, action items and SOP documents sit together. When a dispatcher flags a route issue in chat or on a call, it becomes a task with an owner and automatic follow-ups.",
    results: [
      "Completed load notes and exception logs stay tied to the task, instead of being chased across chat threads and spreadsheets",
      "Incoming dispatchers read one workspace view and the AI shift summary rather than scrolling hundreds of messages",
      "Detention, route changes and pickup exceptions are tracked tasks with an owner and a due time",
      "A shift that ends mid-issue hands over with full context, instead of asking what happened on a load three times",
    ],
    metrics: [
      { label: "Shift handover", before: "35 to 45 minutes", after: "10 to 15 minutes" },
      { label: "Chasing load and exception updates before billing", before: "20 to 30 minutes a day", after: "logged as they happen, in one place" },
    ],
    headline: { stat: "35–45 min → 10–15 min", label: "shift handovers" },
    published: "December 2026",
  },
  {
    slug: "arvex-fleet-solutions",
    name: "Arvex Fleet Solutions",
    client: "Arvex Fleet Solutions · Fleet maintenance and operations",
    title: "How Arvex stopped losing maintenance follow-ups between tools",
    description: "A fleet maintenance team put parts orders, inspection sign-offs and breakdown escalations next to the conversation about them.",
    summary: "Arvex coordinates preventative maintenance, vehicle downtime and escalations across regional teams. Conversations lived in one tool and the next action in another, so items stalled.",
    challenge: "A driver or coordinator would report a warning light or book a service bay in one place, while parts availability and shop estimates were discussed somewhere else. With no single thread tying the conversation to the next action, work stalled while everyone assumed someone else was following up.",
    approach: "Discussion now sits next to the tasks, documents and AI follow-ups. Routine status checks happen in writing, with clear ownership and nudges on anything overdue.",
    results: [
      "Parts orders, inspection sign-offs and shop schedules are tracked tasks rather than informal reminders",
      "When a unit goes down, service notes, vendor updates and next steps stay in one thread",
      "Coordinators can see what is blocked and what is cleared without booking extra status calls",
      "Time goes on vehicle uptime instead of playing status detective",
    ],
    metrics: [
      { label: "Maintenance follow-ups slipping between shifts", before: "2 to 3 at a time", after: "none missed in tracking" },
      { label: "Places to check during a breakdown", before: "3 or more tools", after: "one thread per unit or issue" },
    ],
    headline: { stat: "3+ tools → 1 thread", label: "per breakdown" },
    published: "December 2026",
  },
  {
    slug: "h2o-logistics",
    name: "H2O Logistics",
    client: "H2O Logistics · Liquid transport and distribution",
    title: "How H2O Logistics keeps field and office on one daily plan",
    description: "A distribution team centralised morning briefings, delivery changes and site access notes so a cover shift never misses a critical instruction.",
    summary: "H2O Logistics runs tight delivery windows, where a small timing miss cascades across routes. Site instructions and schedule changes were scattered across messages and standalone files.",
    challenge: "A new coordinator or a cover shift could miss a critical site access note or delay a follow-up call, because schedule changes and site-specific instructions lived in different places.",
    approach: "Daily coordination, shared operational documents and follow-up tracking moved into one workspace, with structured summaries from check-in calls.",
    results: [
      "Morning briefings, delivery adjustments and site access notes sit in one place for field and office coordinators",
      "When a client moves a window, the affected tasks and follow-ups update in the same workspace",
      "Gate procedures, tank and site notes and escalation steps live in shared documents linked to daily operations",
      "Less back and forth noise, which makes daily deliveries and customer updates easier to keep on track",
    ],
    metrics: [
      { label: "Daily schedule and site-note alignment", before: "25 to 30 minutes", after: "8 to 10 minutes" },
      { label: "Schedule changes", before: "frequent ad-hoc calls", after: "visible to everyone on one board and document" },
    ],
    headline: { stat: "25–30 min → 8–10 min", label: "daily alignment" },
    published: "December 2026",
  },
  {
    slug: "north-foundry",
    name: "North Foundry",
    client: "North Foundry · Engineering, product and client delivery studio",
    title: "How North Foundry turns client calls into shipped work",
    description: "The studio that builds WebflowX uses it to stop decisions and action items from fading between meetings, specs and delivery threads.",
    summary: "North Foundry juggles several builds, client feedback loops and technical decisions at once. Tool sprawl was a silent tax on all of them.",
    challenge: "Architectural calls and scope clarifications happened in a meeting or a chat thread, while specs lived in documents and tasks lived somewhere else. That caused duplicate questions, missed edge cases and late follow-ups.",
    approach: "Chat, collaborative documents, meetings and task follow-ups moved under one roof, so decisions and next steps stay anchored to the work itself.",
    results: [
      "Action items, technical decisions and client requirements from calls become clear tasks instead of fading in notes",
      "Engineers, product leads and client-facing people check decisions, documents and progress in one place",
      "Automated reminders and structured summaries keep deliverables moving between check-ins",
      "No more rewriting meeting notes into action items by hand",
    ],
    metrics: [
      { label: "Turning calls and chats into tracked tasks", before: "45 to 60 minutes a week", after: "10 to 15 minutes a week" },
      { label: "Finding a past decision", before: "split across threads, specs and tickets", after: "linked to the work itself" },
    ],
    headline: { stat: "45–60 min → 10–15 min", label: "a week on meeting notes" },
    published: "December 2026",
  },
]
