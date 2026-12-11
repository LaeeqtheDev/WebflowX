import type { Metadata } from "next"
import Link from "next/link"
import Image from "next/image"
import { Bell, CalendarDays, FileUp, GitBranch, KeyRound, Send, Webhook, Workflow } from "lucide-react"

export const metadata: Metadata = {
  title: "Integrations",
  description: "Connect WebflowX to Zapier, Make, GitHub and your calendar app, bring in Slack, Discord and Notion exports, or build your own with API keys and webhooks.",
  alternates: { canonical: "/integrations" },
  openGraph: { title: "Integrations | WebflowX", description: "Zapier, Make, GitHub, calendar apps, Slack and Notion imports, API keys and webhooks.", url: "/integrations" },
}

// Only list what ships today. Plan names must match src/lib/plans.ts.
const CONNECTORS = [
  { id: "zapier", icon: Workflow, name: "Zapier", plan: "Startup and up", what: "Create to-dos or post messages from other apps. On Growth and up, WebflowX can also start a Zap.", steps: [
    "In WebflowX, open Integrations and create an API key (to send into WebflowX).",
    "In Zapier, add a Webhooks by Zapier action, choose POST, and use the address and example shown under Developer docs.",
    "To start a Zap from WebflowX (Growth and up), choose the Catch Hook trigger, copy its address, and paste it into a new outgoing webhook.",
  ], note: "Zapier may require a paid Zapier plan for its webhook steps." },
  { id: "make", icon: Workflow, name: "Make", plan: "Startup and up", what: "The same two directions as Zapier, inside a Make scenario.", steps: [
    "Create an API key in WebflowX.",
    "In Make, add an HTTP request module with the address and example shown under Developer docs.",
    "To start a scenario from WebflowX (Growth and up), add a Custom webhook trigger and paste its address into a new outgoing webhook.",
  ] },
  { id: "calendar", icon: CalendarDays, name: "Google, Outlook and Apple Calendar", plan: "All plans", what: "See the due dates of your open to-dos in the calendar you already use.", steps: [
    "Open Calendar in WebflowX and choose Add to my calendar app.",
    "Copy your private link.",
    "In Google Calendar choose Other calendars, +, From URL. Outlook and Apple Calendar can subscribe to the same link.",
  ], note: "This is one way: changes in your calendar app do not come back. Calendar apps refresh every few hours." },
  { id: "github", icon: GitBranch, name: "GitHub", plan: "Growth and up", what: "Pushes, pull requests, issues, releases and failed builds appear in a channel.", steps: [
    "In WebflowX, open Integrations, choose Connect repo and pick a channel.",
    "In GitHub, open the repository settings and add a webhook with the address and secret shown.",
    "Set the content type to application/json and choose the events you want.",
  ] },
  { id: "import", icon: FileUp, name: "Slack, Discord and Notion import", plan: "Owners and admins", what: "Bring channels from a Slack or Discord export and pages from a Notion export.", steps: [
    "Download the export from Slack or Notion, or export Discord channels as JSON with DiscordChatExporter.",
    "In WebflowX, open workspace settings and choose Import.",
    "Pick the file and check what will be brought in.",
  ], note: "This is a one-time copy, not a live connection." },
  { id: "incoming", icon: Bell, name: "Incoming webhooks", plan: "Startup and up", what: "A private web address that posts into one channel. Good for alerts from other tools.", steps: [
    "Create an incoming webhook and pick a channel.",
    "Give the address to the tool that should post. It sends a short text message to it.",
  ] },
  { id: "outgoing", icon: Send, name: "Outgoing webhooks", plan: "Growth and up", what: "WebflowX sends a signed notice to your address when a message is posted or a to-do is created or completed.", steps: [
    "Create an outgoing webhook with your https address.",
    "Choose the events. Locked channels are left out unless you turn them on.",
  ] },
  { id: "api", icon: KeyRound, name: "API", plan: "Startup and up", what: "Read channels, members, messages and to-dos, post messages and create to-dos from your own scripts.", steps: [
    "Create an API key in Integrations and keep it secret.",
    "Copy the ready-made examples under Developer docs.",
  ] },
]

export default function IntegrationsPage() {
  return (
    <div className="min-h-screen bg-[#fbf9f7] text-[#1b1017]">
      <header className="border-b border-[#381d2a]/10 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5 font-semibold">
            <Image src="/logo.png" alt="" width={28} height={28} className="h-7 w-7 rounded-lg" />
            WebflowX
          </Link>
          <Link href="/auth?mode=signup" className="rounded-full bg-[#381d2a] px-4 py-1.5 text-sm font-medium text-white">Get started</Link>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <nav aria-label="Breadcrumb" className="text-sm text-[#1b1017]/70">
          <Link href="/" className="hover:text-[#a82d0a]">Home</Link> / <span aria-current="page">Integrations</span>
        </nav>
        <h1 className="mt-6 flex items-center gap-3 text-4xl font-semibold tracking-tight"><Webhook className="size-8 text-[#c2370d]" aria-hidden="true" /> Connect your other tools</h1>
        <p className="mt-4 max-w-2xl text-lg text-[#1b1017]/75">
          Everything below works today. Admins set most of it up in the workspace menu under Integrations.
        </p>
        <ul aria-label="Jump to" className="mt-8 flex flex-wrap gap-2">
          {CONNECTORS.map((c) => (
            <li key={c.id}><a href={`#${c.id}`} className="inline-block rounded-full border border-[#381d2a]/15 bg-white px-4 py-2 text-sm hover:border-[#ff5018]">{c.name}</a></li>
          ))}
        </ul>
        <div className="mt-10 space-y-5">
          {CONNECTORS.map(({ id, icon: Icon, name, plan, what, steps, note }) => (
            <section key={id} id={id} className="scroll-mt-6 rounded-2xl border border-[#381d2a]/10 bg-white p-6">
              <div className="flex flex-wrap items-center gap-3">
                <Icon className="size-5 text-[#c2370d]" aria-hidden="true" />
                <h2 className="text-xl font-semibold">{name}</h2>
                <span className="rounded-full bg-[#f7f2ee] px-3 py-1 text-xs font-medium text-[#1b1017]/75">{plan}</span>
              </div>
              <p className="mt-3 text-[15px] text-[#1b1017]/75">{what}</p>
              <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm">
                {steps.map((s) => <li key={s}>{s}</li>)}
              </ol>
              {note && <p className="mt-3 text-sm text-[#1b1017]/70">{note}</p>}
            </section>
          ))}
        </div>
        <p className="mt-10 text-[15px] text-[#1b1017]/75">
          Need a tool that is not here? Email <a href="mailto:hello@northfoundry.co?subject=WebflowX%20integration" className="text-[#c2370d] underline underline-offset-4">hello@northfoundry.co</a> and tell us what your team uses.
        </p>
      </main>
      <footer className="border-t border-[#381d2a]/10 py-8 text-center text-sm text-[#1b1017]/70">
        <Link href="/terms" className="hover:text-[#a82d0a]">Terms</Link> · <Link href="/privacy" className="hover:text-[#a82d0a]">Privacy</Link> · <Link href="/security" className="hover:text-[#a82d0a]">Security</Link> · WebflowX by North Foundry
      </footer>
    </div>
  )
}
