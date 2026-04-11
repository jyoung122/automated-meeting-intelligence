# Automated Meeting Intelligence

Two systems, one repo. **AUTX** automates Salesforce data entry for sales reps. **DSIP** automates meeting intelligence and pod recommendations for Diamanti's sales organisation.

Both run on a MacBook via Claude Code — no servers, no databases, no Docker. Transcripts come in from Fireflies, Claude does the analysis, results go out by email.

---

## What's in This Repo

### AUTX — Automated SFDC Logging

For any sales team using Fireflies + Salesforce. Reps have meetings → AUTX extracts 25 CRM fields via Claude → rep approves by email → record created in Salesforce.

| Module | When | What It Does |
|--------|------|-------------|
| AUTX-1 Onboarding | One-time | Validates Fireflies key, links SFDC user, sends welcome |
| AUTX-2 Morning Briefing | Daily 6 AM | Emails each rep their schedule with account context |
| AUTX-3 Transcript Processor | Every 30 min | Core pipeline: poll → extract → approve → log |
| AUTX-4 Evening Digest | Daily 6 PM | Team activity summary + gap analysis |

### DSIP — Diamanti Sales Intelligence Pipeline

For Diamanti's pod-based sales team (75 Fusion X demos/month target). Ingests pod meeting transcripts, tracks demo counts and open items, generates weekly AI-driven pod recommendations, delivers Monday morning digests.

| Phase | When | What It Does |
|-------|------|-------------|
| Ingest | Every 2 hours | Polls Fireflies per rep, deduplicates, queues new transcripts |
| Extract | After ingest | Claude reads transcripts, extracts action items, demo status, attendees |
| Track | After extract | Aggregates per-pod metrics: demos MTD, open items, compliance rates |
| Recommend | Monday 6 AM | Claude generates top-5 priority actions per pod |
| Digest | Monday 7 AM | Formatted email to each pod lead + manager rollup |

---

## Prerequisites

- **macOS** with Microsoft Outlook installed and signed into a team or service email account
- **Node.js 18+** — `node --version` should show `v18.x.x` or higher
- **Claude Code** — install from [claude.ai/code](https://claude.ai/code)
- **Fireflies.ai API key(s)** — one per rep (Settings → Integrations → Developer in Fireflies)
- **Git** — to clone this repo

For AUTX only:
- Salesforce connected app credentials (Client ID + Client Secret + Refresh Token)

---

## Quick Start — DSIP

This is the fastest path to value. Takes about 15 minutes once you have Fireflies API keys.

**1. Install dependencies**

```bash
node --version   # should be 18+
git clone <repo-url>
cd automated-meeting-intelligence
```

No `npm install` needed — zero external dependencies for v1.

**2. Create your config file**

```bash
cp config/dsip-config.example.json config/dsip-config.json
```

Open `config/dsip-config.json` and fill in:
- Pod names and member lists
- Fireflies API key for each member
- Pod lead email addresses
- Manager email for the weekly rollup

See `docs/spec/config-schema.md` for the full field reference.

**3. Test it dry**

```bash
npm run dsip:test
```

This runs the full pipeline but sends no emails and writes no state. You'll see what it would do printed to the terminal.

**4. Run for real**

```bash
npm run dsip:ingest    # poll Fireflies, queue new transcripts
```

Then in Claude Code:
```
run dsip extract and recommend for all pods
```

Claude Code reads `skills/dsip-pipeline/SKILL.md`, pulls each transcript, extracts structured data, and writes recommendations. Then:

```bash
npm run dsip:digest    # send Monday morning emails
```

**5. Set up the schedule** (optional)

Add Claude Code schedule entries in `.claude/settings.json` — see `docs/spec/dsip-pipeline.md` for the cron expressions.

---

## Quick Start — AUTX

**1. Configure Salesforce auth**

```bash
# Create config/sfdc_auth.json with your connected app credentials
# See skills/sfdc-client/SKILL.md for the exact schema
```

**2. Initialize rep config**

```bash
# Create config/config.json with rep list and system settings
# See skills/sfdc-client/SKILL.md for schema
```

**3. Cache the field schema and refresh your token**

```bash
npm run refresh-token
npm run refresh-schema
```

**4. Onboard a rep**

```bash
npm run onboard -- --name "Jane Smith" --email jane@company.com --fireflies-key YOUR_KEY
```

**5. Test the core pipeline**

```bash
npm run process-transcripts:dry   # no SFDC writes, no emails
npm run process-transcripts       # live run
```

---

## All Commands

```bash
# DSIP
npm run dsip            # run all phases
npm run dsip:ingest     # phase 1: poll Fireflies
npm run dsip:track      # phase 3: update pod metrics
npm run dsip:digest     # phase 5: send emails
npm run dsip:test       # dry run, no emails or state changes

# AUTX
npm run process-transcripts        # AUTX-3: core pipeline
npm run process-transcripts:dry    # dry run
npm run morning-briefing           # AUTX-2
npm run evening-digest             # AUTX-4
npm run evening-digest:preview     # preview without sending
npm run onboard                    # AUTX-1: onboard a rep

# Utilities
npm run refresh-schema    # refresh SFDC Event field schema cache
npm run refresh-token     # refresh SFDC OAuth token
npm run validate-ff-key   # validate a Fireflies API key
```

---

## Project Structure

```
automated-meeting-intelligence/
├── README.md                    ← You are here
├── CLAUDE.md                    ← Claude Code execution modes (read this first)
├── workflow.md                  ← Full system architecture and schedules
├── CONVENTIONS.md               ← Coding standards, API patterns
│
├── skills/                      ← All business logic lives here
│   ├── dsip-pipeline/           ← DSIP core: ingest, extract, track, recommend, digest
│   ├── compass-client/          ← CRM integration stub (pending API details)
│   ├── transcript-processor/    ← AUTX-3: core pipeline orchestrator
│   ├── morning-briefing/        ← AUTX-2
│   ├── evening-digest/          ← AUTX-4
│   ├── onboarding/              ← AUTX-1
│   ├── fireflies-client/        ← Shared: Fireflies GraphQL API
│   ├── sfdc-client/             ← Shared: Salesforce REST API
│   ├── outlook-email/           ← Shared: macOS Outlook send/read
│   └── field-extractor/         ← Shared: Claude extraction + reply parsing
│
├── config/                      ← Runtime state (gitignored — never commit)
│   ├── dsip-config.json         ← Pod roster + API keys (copy from .example.json)
│   ├── dsip-ledger.json         ← Processed meeting history
│   ├── dsip-state.json          ← Pod metrics + recommendations
│   ├── config.json              ← AUTX: rep list + system settings
│   ├── sfdc_auth.json           ← AUTX: Salesforce OAuth credentials
│   ├── schema_cache.json        ← AUTX: cached SFDC Event field schema
│   └── ledger.json              ← AUTX: transcript processing history
│
├── templates/                   ← Email templates
│   ├── approval-email.md
│   ├── morning-briefing.md
│   └── evening-digest.html
│
└── docs/
    ├── spec/                    ← Technical reference (architecture, schemas, integrations)
    └── plans/                   ← Dated implementation plans with burndown checklists
```

Each skill follows the same anatomy:
```
skills/{skill-name}/
├── SKILL.md       ← Read this first. API contracts, workflow, error handling.
├── scripts/       ← Executable Node.js scripts
└── examples/      ← Sample inputs/outputs for testing
```

---

## How Claude Code Executes Workflows

When you tell Claude Code to "run the DSIP pipeline" or "run AUTX-3", it:

1. Reads the relevant `SKILL.md` to understand the workflow steps
2. Calls the Node.js scripts via Bash for API calls and file I/O (e.g., polling Fireflies, reading config, writing ledger)
3. Handles the intelligence work itself — reading transcripts, extracting data, generating recommendations — in its own context
4. Calls `update-state.js` or equivalent to persist the results

Scripts are tools Claude Code picks up and uses. The "brain" is Claude Code. This means no Claude API key setup in scripts — it uses its own session.

---

## Guardrails

- Never hardcode credentials — all secrets live in `config/` (gitignored)
- Never edit `config/dsip-ledger.json` or `config/ledger.json` by hand — managed by the pipeline
- Always use `--dry-run` before the first live run on a new system
- One rep/pod failure must never block others — per-rep try/catch throughout
- Compass sync is non-blocking — DSIP runs fully without it

---

## Documentation Index

| Document | What It Covers |
|----------|---------------|
| `CLAUDE.md` | Claude Code execution modes: scheduled vs interactive |
| `workflow.md` | Full AUTX system architecture and execution flows |
| `CONVENTIONS.md` | Coding standards, API patterns, architectural decisions |
| `skills/*/SKILL.md` | Per-skill contracts — read before touching any skill |
| `docs/spec/architecture.md` | How AUTX and DSIP relate; the skill execution model |
| `docs/spec/config-schema.md` | Complete reference for all JSON config files |
| `docs/spec/dsip-pipeline.md` | DSIP data flow, phase details, schedule setup |
| `docs/spec/compass-integration.md` | CRM integration — what Jared needs to provide |
| `docs/spec/macos-setup.md` | Full environment setup guide for macOS |
| `docs/plans/` | Dated implementation plans with burndown checklists |
