# AUTX — Automated Meeting Intelligence

Eliminates manual Salesforce data entry by automatically converting Fireflies.ai meeting transcripts into SFDC Event records — with minimal rep involvement.

**How it works:** Rep has a meeting → Fireflies records it → AUTX extracts 25 CRM fields via Claude → Rep approves by email reply → Record logged to Salesforce.

---

## Modules

| Module | Trigger | Purpose |
|--------|---------|---------|
| **AUTX-1** Onboarding | Manual | One-time rep setup: validate Fireflies key, link SFDC user, send welcome email |
| **AUTX-2** Morning Briefing | Daily 6 AM | Email each rep their scheduled meetings for the day with account/contact context |
| **AUTX-3** Transcript Processor | Every 30 min (8 AM–6 PM) | Core pipeline: poll → extract → approve → log |
| **AUTX-4** Evening Digest | Daily 6 PM | Team activity summary + gap analysis for reps and leadership |

---

## Setup

**Prerequisites:** Node.js >=18, Fireflies.ai API key(s), Salesforce connected app credentials, local Outlook configured.

**1. Configure Salesforce auth**

Create `config/sfdc_auth.json` with your connected app credentials (see `skills/sfdc-client/SKILL.md` for schema).

**2. Initialize system config**

Create `config/config.json` with system settings (see `skills/sfdc-client/SKILL.md` for schema).

**3. Cache the SFDC Event schema**

```bash
npm run refresh-token
npm run refresh-schema
```

**4. Onboard a rep**

```bash
npm run onboard -- --name "Jane Smith" --email jane@company.com --fireflies-key YOUR_KEY
```

---

## Running

```bash
# Core pipeline (usually runs on schedule)
npm run process-transcripts

# Dry run — no SFDC writes, no emails sent
npm run process-transcripts:dry

# Morning briefing
npm run morning-briefing

# Evening digest
npm run evening-digest

# Preview digest without sending
npm run evening-digest:preview

# Maintenance
npm run refresh-schema    # Refresh SFDC Event field schema
npm run refresh-token     # Refresh SFDC OAuth token
npm run validate-ff-key   # Validate a Fireflies API key
```

---

## Architecture

```
skills/
├── transcript-processor/   # AUTX-3: Core pipeline orchestrator
├── morning-briefing/        # AUTX-2: Daily rep briefings
├── evening-digest/          # AUTX-4: Team digest
├── onboarding/              # AUTX-1: Rep setup
├── fireflies-client/        # Shared: Fireflies GraphQL API
├── sfdc-client/             # Shared: Salesforce REST API
├── outlook-email/           # Shared: Local Outlook send/read
└── field-extractor/         # Shared: Claude extraction + reply parsing

config/                      # Runtime state (gitignored)
├── config.json              # Rep configs + system settings
├── sfdc_auth.json           # SFDC OAuth credentials
├── schema_cache.json        # Cached SFDC Event field schema
└── ledger.json              # Transcript processing history

templates/                   # Email templates
```

Each skill is self-contained with a `SKILL.md` (API contracts, I/O shapes, error handling), `scripts/`, and `examples/`. Read `SKILL.md` before touching a skill.

**Build order for implementation:** `sfdc-client` → `fireflies-client` → `field-extractor` → `outlook-email` → `onboarding` → `transcript-processor` → `morning-briefing` → `evening-digest`

---

## Key Design Decisions

- **No external dependencies** — raw Node.js for v1 iteration speed
- **Per-rep Fireflies keys** — required by Fireflies API scoping; AUTX-1 makes setup fast
- **Single SFDC integration user** — avoids per-rep OAuth token management; `OwnerId` set per-record
- **Email-based approvals** — reps live in their inbox; no context switch to a web UI
- **Auto-approve on timeout** — ensures 100% SFDC coverage when reps don't respond
- **Dynamic schema** — reads `Event/describe` on each schema refresh; new SFDC fields picked up automatically
- **Confidence scores** — flags uncertain extractions (⚠️) for rep review

---

## Guardrails

- Never hardcode credentials — all secrets live in `config/` (gitignored)
- Never edit `config/ledger.json` manually — managed by AUTX-3
- Always validate SFDC writes before updating the ledger
- Always handle failures per-rep — one rep's error must not block others
- Test with `--dry-run` before any production run

---

## Docs

| File | Contents |
|------|----------|
| `CLAUDE.md` | Claude Code execution modes and task guide |
| `workflow.md` | Full system architecture, schedules, and execution flows |
| `CONVENTIONS.md` | Coding standards, architectural decisions, API patterns |
| `skills/*/SKILL.md` | Per-skill API contracts, inputs/outputs, error handling |
