# Knowing what breaks, and telling people

Three separate things, often confused:

| | What it answers | Where |
|---|---|---|
| **Status page** | Is it working, right now? | `/status`, public |
| **Uptime monitor** | It stopped working — wake someone up | outside our hosting, **still to set up** |
| **Error reporting** | *Why* did it break? | a webhook, or Sentry |
| **Notices** | Tell every customer | `/dashboard/notices` |

## Error reporting

Two options, and you can run both.

**The webhook (already built, free, five seconds).** Set `ERROR_WEBHOOK_URL` to a Slack or Discord
incoming webhook and crashes arrive in a channel. No account, no bill, no code.

```
npx convex env set ERROR_WEBHOOK_URL https://hooks.slack.com/services/...
```
Also set it in Vercel, since the web server reports separately from the backend.

**Sentry (now wired up).** Gives stack traces against your source, groups repeats, and tells you which
release broke. Set these in Vercel:

| Name | What it is |
|---|---|
| `NEXT_PUBLIC_SENTRY_DSN` | from the Sentry project — **nothing runs without it** |
| `SENTRY_ORG`, `SENTRY_PROJECT` | for uploading source maps |
| `SENTRY_AUTH_TOKEN` | the upload token; without it the build still works, just untraced |

Without a DSN the build is byte-for-byte what it was before: the plugin does not run, no source maps
are uploaded, and no step can fail a deploy. The DSN's ingest host is added to the content-security
policy automatically, so reports can leave and nothing else can.

Deliberately off: session replay and personal data (`sendDefaultPii: false`). A crash report should
carry the crash, not the conversation someone was having when it happened. Traces are sampled at 5%
to keep the free tier usable; errors are always sent.

## Telling everyone

`/dashboard/notices` — one notice at the top of every workspace, for an incident, planned
maintenance, or a change people would otherwise trip over. Each person can close it.

Only an address in `PLATFORM_ADMIN_EMAILS` can open that page or send one:

```
npx convex env set PLATFORM_ADMIN_EMAILS hello@northfoundry.co
```

**An empty setting means nobody, not everybody.** Until it is set, nobody can send a notice, which is
the right way round for something that reaches every customer at once.

Push is a tick box on each notice rather than the default, and wakes one device per person. Worth it
when something is broken; not for "we shipped a thing".

**It cannot tell people the site is down.** A notice is shown inside the app, so if the app is down
nobody sees it. Point the link at `/status`, which is a separate page, and remember the honest order:
the monitor tells *you*, you tell *them*.

## Still to do

Set up the uptime monitor — `docs/uptime.md`, five minutes, free. Nothing in this file replaces it:
everything here runs inside the thing being watched.
