# Architecture Overview

How AUTX and DSIP fit together, how the skill execution model works, and why things are built the way they are.

---

## Two Systems, One Pattern

This repo contains two automation systems built on the same architectural foundation.

**AUTX** (Automated SFDC Logging) is the original system — it turns Fireflies meeting recordings into Salesforce Event records with rep approval by email reply. It's generic: any sales team using Fireflies + Salesforce can use it.

**DSIP** (Diamanti Sales Intelligence Pipeline) is layered on top for Diamanti specifically. Instead of writing to Salesforce, it tracks pod-level demo activity, generates weekly AI recommendations, and delivers Monday morning digests to pod leads.

```
┌──────────────────────────────────────────────────────────────┐
│                     Fireflies.ai                             │
│            (meeting recordings + transcripts)                │
└──────────────────────┬───────────────────────────────────────┘
                       │ GraphQL API
         ┌─────────────▼─────────────┐
         │      fireflies-client     │  (shared skill)
         └──────────┬────────────────┘
          ┌─────────┘
          │
    ┌─────▼──────────────┐      ┌──────────────────────────┐
    │    AUTX Pipeline   │      │     DSIP Pipeline        │
    │                    │      │                          │
    │  Extract → Approve │      │  Extract → Track →       │
    │  → Log to SFDC     │      │  Recommend → Digest      │
    └─────────┬──────────┘      └─────────┬────────────────┘
              │                           │
    ┌─────────▼──────────┐      ┌─────────▼────────────────┐
    │    sfdc-client     │      │    compass-client (stub) │
    │  (Salesforce API)  │      │    (CRM sync — TBD)      │
    └────────────────────┘      └──────────────────────────┘
              │                           │
    ┌─────────▼───────────────────────────▼────────────────┐
    │                   outlook-email                       │
    │          (send + read via local macOS Outlook)       │
    └──────────────────────────────────────────────────────┘
```

Both systems share:
- `fireflies-client` for pulling transcripts
- `outlook-email` for sending digests and approval emails
- `field-extractor` (AUTX) / Claude-in-context (DSIP) for extraction
- JSON config files for all runtime state

---

## The Skill Model

Everything is a "skill" — a self-contained module with three parts:

```
skills/{skill-name}/
├── SKILL.md       ← The contract. Read before touching anything.
├── scripts/       ← Node.js scripts Claude Code calls via Bash
└── examples/      ← Sample inputs and outputs for testing
```

**SKILL.md is not just documentation — it's executable spec.** When Claude Code runs a scheduled job, it reads the SKILL.md to understand what to do, then calls the scripts as needed. The scripts handle API calls and file I/O. Claude Code handles the intelligence.

This means:
- Changing a workflow means updating SKILL.md (and maybe a script)
- Adding a new field to extract requires zero code changes — just schema cache refresh
- A junior dev can understand any skill by reading its SKILL.md without understanding the whole system

---

## How Claude Code Executes a Workflow

When you run `claude "run dsip pipeline for pod-001"` or a schedule fires, here's what happens:

```
1. Claude Code reads skills/dsip-pipeline/SKILL.md
        ↓
2. SKILL.md says: run run-pipeline.js --phase ingest
        ↓
3. Script polls Fireflies, writes new transcript IDs to dsip-ledger.json
        ↓
4. SKILL.md says: for each new transcript, get full data and extract
        ↓
5. Claude Code calls get-transcript.js --id {id} → reads JSON output
        ↓
6. Claude Code reads the transcript content IN ITS OWN CONTEXT
        ↓
7. Claude Code generates the extraction JSON (action items, demo status, etc.)
        ↓
8. Claude Code calls update-state.js --op add-meeting --data '{...}'
        ↓
9. Script persists to dsip-ledger.json
        ↓
10. Repeat for recommendations and digest...
```

Steps 2, 3, 8, 9 are Node.js scripts. Steps 4, 6, 7 are Claude Code thinking. This is why "no separate API key management" — Claude Code is already authenticated.

---

## Shared Skills vs Module Skills

**Shared skills** are used by multiple modules. They're utility libraries.

| Skill | Talks to | Used by |
|-------|----------|---------|
| `fireflies-client` | Fireflies.ai GraphQL | AUTX-1, AUTX-3, DSIP-Ingest |
| `sfdc-client` | Salesforce REST | AUTX-1, 2, 3, 4 |
| `outlook-email` | macOS Outlook (AppleScript) | All modules |
| `field-extractor` | Claude API | AUTX-3, AUTX-4 |
| `compass-client` | Diamanti CRM (stub) | DSIP-Sync |

**Module skills** are top-level pipelines that compose the shared skills.

| Module | Composes |
|--------|---------|
| `onboarding` (AUTX-1) | fireflies-client + sfdc-client + outlook-email |
| `morning-briefing` (AUTX-2) | sfdc-client + outlook-email |
| `transcript-processor` (AUTX-3) | fireflies-client + sfdc-client + field-extractor + outlook-email |
| `evening-digest` (AUTX-4) | sfdc-client + field-extractor + outlook-email |
| `dsip-pipeline` | fireflies-client + compass-client + outlook-email |

---

## State Management

No database. All state is JSON files in `config/`.

| File | What It Tracks | Managed By |
|------|----------------|------------|
| `config/dsip-config.json` | Pod roster, API keys, system settings | Jared (human) |
| `config/dsip-ledger.json` | Which meetings have been processed and what was extracted | `run-pipeline.js` |
| `config/dsip-state.json` | Per-pod metrics, recommendations | `run-pipeline.js`, `update-state.js` |
| `config/config.json` | AUTX rep list, system settings | Human setup |
| `config/ledger.json` | AUTX transcript processing history | AUTX-3 |
| `config/sfdc_auth.json` | Salesforce OAuth tokens | `refresh-token.js` |
| `config/schema_cache.json` | Cached SFDC Event field schema | `refresh-schema.js` |

**Rule:** Never edit ledger or state files by hand. Scripts own them. If you need to reprocess something, remove its entry from the ledger programmatically or via a script.

---

## Why These Design Choices

**No npm dependencies**
Every `npm install` is a maintenance burden and a supply chain risk. Node 18+ ships with native `fetch`, `crypto`, and everything else we need. Zero dependencies means `git clone` + `node script.js` and it works.

**JSON config files instead of a database**
Fewer than 10 pods, fewer than 10 reps. JSON is human-readable and debuggable. If this scales to 50+ pods, SQLite is the right next step — the config interface is abstracted enough to make that swap in one file.

**macOS Outlook via AppleScript instead of SMTP or MS Graph**
Avoids IT involvement entirely. The email comes from whoever is logged into the Outlook on that machine. No new service accounts, no API credentials, no port-forwarding. Works on day one.

**Per-rep Fireflies keys instead of an admin API**
Fireflies scopes access by key owner. There is no admin endpoint to pull all users' transcripts — only the transcript owner can pull their own. Per-rep keys are the only option. AUTX-1 onboarding makes this fast.

**Claude Code as execution engine instead of scheduled Node processes**
Claude Code handles authentication, scheduling, error reporting, and logging. The scripts just do the I/O. This means the "intelligence" (extraction, recommendations) requires no API key management in code.

---

## Implementation Status

| Component | Status |
|-----------|--------|
| `fireflies-client` scripts | Implemented |
| `outlook-email` scripts | Implemented |
| `dsip-pipeline` skill + scripts | Implemented |
| `compass-client` stub | Documented (pending Jared's API details) |
| `sfdc-client` scripts | Stub — implement if AUTX needed |
| `field-extractor` scripts | Stub — implement if AUTX needed |
| `transcript-processor` | Stub — implement if AUTX needed |
| `morning-briefing` | Stub — implement if AUTX needed |
| `evening-digest` | Stub — implement if AUTX needed |
| `onboarding` | Stub — implement if AUTX needed |
