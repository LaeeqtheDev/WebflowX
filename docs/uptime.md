# Knowing when WebflowX is down

The app now says, on demand, whether it is working. What it cannot do is tell *you* when it stops —
nothing inside a broken system can be relied on to report that it is broken. That part needs a
monitor outside our hosting, and it takes about five minutes to set up.

## What exists in the code

**`/api/health`** — public, uncached, cheap. It checks:

| Check | What it means |
|---|---|
| `web` | The web server is serving requests. |
| `database` | One cheap public read against Convex answered within 4 seconds. If this fails, nothing in the app works. |
| `meetings` | LiveKit is configured. Meetings, voice rooms and captions need it. |

It returns **200** when every check passes and **503** when any fails, which is what an uptime monitor
watches for. The body lists each check with how long it took.

**`/status`** — the public page people can open, built on the same checks, in plain words.

## What you still have to set up (five minutes, free)

Pick any external monitor — UptimeRobot, BetterStack and Cron-monitor all have free tiers that cover
this. Then:

1. Add an **HTTP(S) monitor** pointing at `https://webflowx.northfoundry.co/api/health`.
2. Check every **5 minutes** (the free tiers allow this).
3. Alert on a **non-200 response**, not only on a timeout, so a 503 from a broken backend pages you.
4. Send the alert to **SMS or a phone push**, not email. You cannot read email before 10pm, and an
   outage that waits until then is an outage your customers found first.
5. Add a second monitor on `https://webflowx.northfoundry.co/` so you also notice if the site itself
   stops serving.

## What this still does not give you

- **No history.** The status page shows now, not the last 90 days, and we promise no uptime figure in
  a contract. The security page says so plainly.
- **No alerting from inside Convex.** A scheduled job cannot report that Convex is down, because it
  would be down too. The monitor has to live somewhere else.
- **No per-customer notice.** Nobody is emailed when something breaks. If a dispatch team is running
  their day on WebflowX, they find out by opening it.
