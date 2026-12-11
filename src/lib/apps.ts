// The apps people can connect to a workspace. Only list what ships today: every card maps to a real feature.
// Plan names must match src/lib/plans.ts.
export type AppCard = {
  id: string
  name: string
  tagline: string
  plan: string
  /** which tool in Integrations does the work, so the button can say where to go */
  uses: "apiKey" | "incoming" | "github" | "outgoing" | "calendar"
  steps: string[]
  note?: string
  /** ready-made recipes: what to point at what */
  recipes?: string[]
}

export const APPS: AppCard[] = [
  { id: "zapier", name: "Zapier", tagline: "Connect 6,000+ tools. Create to-dos or post messages from other apps.", plan: "Startup and up", uses: "apiKey",
    steps: ["Create an API key below.", "In Zapier, add a Webhooks by Zapier action, choose POST, and paste the address and example from Developer docs.", "To start a Zap from WebflowX (Growth and up), use the Catch Hook trigger and paste its address into an outgoing webhook."],
    recipes: ["New row in a Google Sheet → to-do in WebflowX", "Paid invoice → message in #sales", "Completed task → row in a spreadsheet"], note: "Zapier may require a paid Zapier plan for webhook steps." },
  { id: "make", name: "Make", tagline: "Build visual automations that send work into WebflowX or start from it.", plan: "Startup and up", uses: "apiKey",
    steps: ["Create an API key below.", "In Make, add an HTTP request module with the address and example from Developer docs.", "To start a scenario from WebflowX (Growth and up), add a Custom webhook trigger and paste its address into an outgoing webhook."] },
  { id: "github", name: "GitHub", tagline: "Pushes, pull requests, issues, releases and failed builds appear in a channel.", plan: "Growth and up", uses: "github",
    steps: ["Choose Connect repo below and pick a channel.", "Copy the address and secret into your repository's webhook settings.", "Choose the events you want and save."] },
  { id: "alerts", name: "Alerts from any tool", tagline: "A private address that posts into one channel. Good for uptime alerts, form submissions and bots.", plan: "Startup and up", uses: "incoming",
    steps: ["Create an incoming webhook below and pick a channel.", "Give the address to the tool that should post. It sends a short text message to it."],
    recipes: ["Website form submission → #leads", "Server or uptime alert → #ops", "Stripe or shop order → #sales"] },
  { id: "webhooks", name: "Your own tools", tagline: "We send a signed event to your address when a message is posted or a task is created or completed.", plan: "Growth and up", uses: "outgoing",
    steps: ["Create an outgoing webhook below with your address.", "Check the events you want.", "Verify the signature on each request with the secret shown once."] },
  { id: "calendar", name: "Google, Outlook and Apple Calendar", tagline: "See your open to-dos' due dates in the calendar you already use.", plan: "All plans", uses: "calendar",
    steps: ["Open Calendar in WebflowX and choose Add to my calendar app.", "Copy your private link.", "In Google Calendar choose Other calendars, +, From URL. Outlook and Apple Calendar can subscribe to the same link."],
    note: "One way: changes in your calendar app do not come back. Calendar apps refresh every few hours." },
]
