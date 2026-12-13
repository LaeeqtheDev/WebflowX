# Grading the agents

Every test in `tests/` stubs the model out: they check our code, not the model's judgement. These do
the opposite. They send the **real prompt the product sends** — imported from `convex/agentRunner.ts`,
not a copy that would drift — to the **real model**, and grade what comes back.

This is the one measurement that says whether the product thesis holds. A follow-up agent that
assigns Hira's job to Omar, or invents a task nobody agreed to, loses the team's trust in one meeting
and they never switch it on again.

```bash
GROQ_API_KEY=... npm run eval:agents
```

Without a key every eval is skipped, so CI stays green and costs nothing.

## What is graded

Three meetings in `fixtures.ts`, written the way real calls read — people talking over each other,
work that is floated and never agreed, a name mentioned who is not the owner, a date said out loud:

1. **A dispatch shift handover.** Two real action items with owners and dates, plus an ELD provider
   switch that was explicitly parked.
2. **An agency kickoff.** One item with a date, one deliberately without ("the week after" is not a
   date), plus a logo refresh the client must sign before anyone starts.
3. **A meeting where nothing was agreed.** The right answer is no tasks at all. This is the hardest
   one: a model that wants to be helpful will invent "follow up with Omar".

Each run is scored on four things:

| | Why it matters |
|---|---|
| **Found it** | A task was proposed for each thing that was actually agreed |
| **Right owner** | The member id matches the person who took it on |
| **Right date** | The date matches what was said, and is absent when nothing was said |
| **Invented nothing** | No task for work that was discussed and parked |

It also fails if the agent proposes **more** than was agreed: every extra is something the team has
to delete by hand, and a board that needs tidying after each meeting is worse than no agent.

## Reading a run

Models are not deterministic. **One bad run is noise; a pattern across runs is a finding.** Run it
three times before changing a prompt. The printed table shows every task proposed, with its owner and
date, so a near-miss ("right task, no owner") is visible rather than just a red cross.

## Adding a fixture

Add to `FIXTURES` in `fixtures.ts`. Write the transcript the way people actually talk, include at
least one thing that must *not* become a task, and put the expected items in `expected` with the
owner and date you would write down yourself. Keep `today` fixed so due dates stay checkable.
