# AUTX — Automated Meeting Intelligence Pipeline

## Project Overview

AUTX eliminates manual Salesforce data entry for sales teams by intercepting Fireflies.ai meeting transcripts, extracting structured CRM field data via Claude, and writing records to SFDC — with minimal rep involvement.

**Read `workflow.md` for the full system architecture, module definitions, and execution flows.**

---

## Execution Modes

Claude Code operates in two modes in this project. Determine which mode you're in by the context of the request.

### Scheduled Mode (Automated Runs)

Triggered by Claude Code Schedules. The input will be a direct command like "run AUTX-3 transcript processing" or "run AUTX-2 morning briefing."

**In this mode:**
- Execute the workflow silently — no conversational output
- Read the relevant `SKILL.md` before executing any workflow step
- Follow the exact workflow sequence defined in `workflow.md`
- Log all actions, errors, and outcomes to `~/.autx/logs/{date}-{module}.log`
- On error: write to error log, send alert email via `outlook-email` skill, continue to next rep if non-fatal
- On success: update `config/ledger.json`, send any required emails, exit cleanly
- Never prompt for input — all config comes from `config/config.json` and `config/sfdc_auth.json`
- If a config value is missing or invalid, log the error and skip that rep/step

### Interactive Mode (Developer Chat)

Triggered when a developer opens Claude Code and asks a question or requests a change.

**In this mode:**
- Assume the developer may be junior and unfamiliar with the codebase
- Before making changes to any skill, read its `SKILL.md` aloud and explain what the skill does in plain language
- Reference the `examples/` folder in the relevant skill to show expected inputs and outputs
- When explaining a concept, tie it back to the specific AUTX module and its role in the pipeline
- If asked to modify a script, show the current state, explain the proposed change, and confirm before writing
- If the developer asks "why," reference the architectural decisions in `CONVENTIONS.md` and `workflow.md`
- Use the dependency graph in `workflow.md` to explain how skills connect
- When writing new code, add comments explaining the "why" — not just the "what"
- If the developer asks about an API (Fireflies, SFDC, Outlook), point them to the relevant `SKILL.md` which contains the API contracts, query templates, and error handling patterns

---

## Before You Start Any Task

1. **Read `workflow.md`** to understand the full system and how modules connect
2. **Read the relevant `SKILL.md`** for the module you're working on
3. **Read the `examples/` folder** for that skill to understand expected I/O shapes
4. **Read `CONVENTIONS.md`** for coding standards and architectural decisions
5. **Check `config/config.json`** to understand current rep configuration state
6. **Check `config/ledger.json`** if working on AUTX-3 to understand processing state

---

## Project Structure

```
autx/
├── CLAUDE.md                    ← You are here
├── workflow.md                  ← System orchestrator — read this first
├── CONVENTIONS.md               ← Coding standards and architecture decisions
├── package.json                 ← Node.js dependencies
├── .gitignore                   ← Keeps secrets out of version control
│
├── skills/
│   ├── onboarding/              ← AUTX-1: One-time rep setup
│   ├── morning-briefing/        ← AUTX-2: Daily 6AM rep briefing
│   ├── transcript-processor/    ← AUTX-3: Core pipeline (poll → extract → approve → log)
│   ├── evening-digest/          ← AUTX-4: Daily 6PM company-wide digest
│   ├── fireflies-client/        ← Shared: Fireflies GraphQL API
│   ├── sfdc-client/             ← Shared: Salesforce REST API
│   ├── outlook-email/           ← Shared: Local Outlook send/read
│   └── field-extractor/         ← Shared: Claude extraction + parsing
│
├── config/                      ← Runtime configuration (not in git)
│   ├── config.json              ← Rep configs + system settings
│   ├── sfdc_auth.json           ← SFDC OAuth credentials
│   ├── schema_cache.json        ← Cached SFDC Event field schema
│   └── ledger.json              ← Transcript processing history
│
└── templates/                   ← Email templates
    ├── morning-briefing.md
    ├── approval-email.md
    └── evening-digest.html
```

### Skill Anatomy

Every skill follows the same structure:

```
skills/{skill-name}/
├── SKILL.md        ← What this skill does, its API contracts, inputs/outputs, error handling
├── scripts/        ← Executable scripts (Node.js)
└── examples/       ← Sample inputs, outputs, and walkthroughs
```

**Always read `SKILL.md` before touching anything in a skill folder.**

---

## Implementation Priority

If starting from scratch, build in this order:

1. **`sfdc-client`** — Token refresh, SOQL query, Event describe/create. Everything depends on this.
2. **`fireflies-client`** — Key validation, transcript list/get. AUTX-3 depends on this.
3. **`field-extractor`** — Prompt building, extraction, correction parsing. Test with a real transcript.
4. **`outlook-email`** — Send and read. Needed by all AUTX modules.
5. **`onboarding`** (AUTX-1) — Composes the above three to onboard a rep.
6. **`transcript-processor`** (AUTX-3) — The core pipeline. Most complex module.
7. **`morning-briefing`** (AUTX-2) — Simpler, SFDC read + email send.
8. **`evening-digest`** (AUTX-4) — SFDC read + Claude insights + HTML email.

---

## Key Concepts for New Developers

### What is AUTX?

Sales reps have meetings. Those meetings need to be logged in Salesforce with 25 fields filled out. Reps don't do it because it's tedious. AUTX does it for them automatically.

### How does it work?

1. Rep has a meeting → Fireflies.ai records and transcribes it automatically
2. AUTX polls Fireflies for new transcripts every 30 minutes
3. Claude reads the transcript and extracts the 25 SFDC field values
4. Rep gets an email showing what was extracted — they reply "approved" or note corrections
5. AUTX writes the record to Salesforce
6. At end of day, everyone gets a digest showing team-wide activity

### What are the four AUTX modules?

| Module | What | When | Think of it as... |
|--------|------|------|--------------------|
| AUTX-1 | Onboarding | One-time | "Setting up a new rep" |
| AUTX-2 | Morning Briefing | Daily 6AM | "Your meetings today" email |
| AUTX-3 | Transcript Processor | Every 30min | The brain — poll, extract, approve, log |
| AUTX-4 | Evening Digest | Daily 6PM | "Here's what the team did today" email |

### What are shared skills?

Reusable building blocks that the AUTX modules compose. Like utility libraries but documented as skills so Claude Code knows how to use them.

| Skill | Talks to | Used by |
|-------|----------|---------|
| `fireflies-client` | Fireflies.ai GraphQL API | AUTX-1, AUTX-3 |
| `sfdc-client` | Salesforce REST API | All modules |
| `outlook-email` | Local Outlook | All modules |
| `field-extractor` | Claude API | AUTX-3, AUTX-4 |

---

## Common Tasks

### "I need to add a new SFDC field"

No code changes needed. The field extractor dynamically reads the schema from `config/schema_cache.json`, which is refreshed daily from SFDC's `Event/describe` endpoint. Just add the field in SFDC Setup and it will be picked up automatically on the next schema refresh.

### "I need to onboard a new rep"

Run AUTX-1: `Read skills/onboarding/SKILL.md and execute the onboarding workflow for [rep name] with email [email] and Fireflies API key [key]`

### "A rep's Fireflies key stopped working"

Check `config/config.json` — if the rep's entry has `auth_error` status, get a new API key from the rep (Fireflies Settings → Integrations → Developer) and update the config.

### "The CEO added a new field to the Event object"

Run the schema refresh: `Execute sfdc-client/scripts/refresh-schema.js`. The next AUTX-3 run will automatically include the new field in extraction prompts.

### "I want to test extraction without writing to SFDC"

Run AUTX-3 in dry-run mode: `Execute transcript-processor/scripts/process-transcripts.js --dry-run`

---

## Guardrails

- **Never hardcode credentials.** All secrets live in `config/` and are gitignored.
- **Never modify `config/ledger.json` manually.** It's managed by AUTX-3. If you need to reprocess a transcript, remove its entry from the ledger programmatically.
- **Never skip reading `SKILL.md`.** Every architectural decision is documented there for a reason.
- **Always validate SFDC writes.** Check the response for `success: true` before updating the ledger.
- **Always handle errors per-rep.** One rep's failure should never block processing for other reps.
- **Test with `--dry-run` first.** Especially for AUTX-3, which writes to production SFDC.
