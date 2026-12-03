// Saves a copy of the Convex database and uploaded files to backups/ on your own computer.
//   npm run backup              the deployment in .env.local
//   npm run backup -- --prod    the production deployment
// The file holds real customer data: keep it private. backups/ is ignored by git.
import { spawnSync } from "node:child_process"
import { mkdirSync } from "node:fs"

mkdirSync("backups", { recursive: true })
const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")
const extra = process.argv.slice(2).filter((a) => a === "--prod")
const run = spawnSync("npx", ["convex", "export", "--include-file-storage", "--path", `backups/webflowx-${stamp}.zip`, ...extra], {
  stdio: "inherit",
  shell: process.platform === "win32",
})
process.exit(run.status ?? 1)
