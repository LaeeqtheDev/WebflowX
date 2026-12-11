// The team apps a workspace admin can switch on with one click. Ids must match APP_IDS in convex/apps.ts.
export type TeamApp = {
  id: "ideas" | "kudos" | "pulse"
  name: string
  tagline: string
  /** one line on who it's for / what you get */
  detail: string
  path: string
}

export const TEAM_APPS: TeamApp[] = [
  { id: "ideas", name: "Idea board", tagline: "Everyone suggests ideas, the team votes, you pick what to do.", detail: "Good for product ideas, event plans, or where to eat on Friday.", path: "ideas" },
  { id: "kudos", name: "Kudos wall", tagline: "Say thanks to a teammate and let the whole team see it.", detail: "They get a notification, and the wall shows who is helping the most.", path: "kudos" },
  { id: "pulse", name: "Team pulse", tagline: "A 10-second check-in each week: how is everyone doing?", detail: "Admins see the team's average only, never who answered what.", path: "pulse" },
]
