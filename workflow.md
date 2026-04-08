# AUTX Workflow Orchestrator

## Overview

AUTX (Automation Transactions) is an automated meeting intelligence pipeline that eliminates manual Salesforce data entry by intercepting Fireflies.ai meeting transcripts, extracting structured CRM field data via Claude, and writing records to SFDC.

**Runtime:** Claude Code + Claude Code Schedules
**Email:** Local Outlook skill
**Auth model:** Per-rep Fireflies API keys + single SFDC integration user

---

## Directory Structure

```
~/.autx/
├── workflow.md                          # This file — orchestrator
├── skills/
│   ├── onboarding/                      # AUTX-1
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── examples/
│   ├── morning-briefing/                # AUTX-2
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── examples/
│   ├── transcript-processor/            # AUTX-3
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── examples/
│   ├── evening-digest/                  # AUTX-4
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── examples/
│   ├── fireflies-client/                # Shared: Fireflies API
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── examples/
│   ├── sfdc-client/                     # Shared: SFDC REST API
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── examples/
│   ├── outlook-email/                   # Shared: Local Outlook
│   │   ├── SKILL.md
│   │   ├── scripts/
│   │   └── examples/
│   └── field-extractor/                 # Shared: Claude extraction
│       ├── SKILL.md
│       ├── scripts/
│       └── examples/
├── config/
│   ├── config.json                      # Rep configs
│   ├── sfdc_auth.json                   # SFDC OAuth creds
│   ├── schema_cache.json                # Event field schema
│   └── ledger.json                      # Processing ledger
└── templates/
    ├── morning-briefing.md
    ├── approval-email.md
    └── evening-digest.html
```

---

## Schedule Triggers

| Schedule | Cron | Invokes |
|----------|------|---------|
| Daily maintenance | `0 5 * * 1-5` | `sfdc-client/scripts/refresh-schema.js` → `sfdc-client/scripts/refresh-token.js` |
| AUTX-2 Morning Briefing | `0 6 * * 1-5` | Workflow: morning-briefing |
| AUTX-3 Transcript Processing | `*/30 8-18 * * 1-5` | Workflow: transcript-processor |
| AUTX-4 Evening Digest | `0 18 * * 1-5` | Workflow: evening-digest |

---

## Workflow Execution Order

### AUTX-1: Onboarding (Manual)

```
1. Read skills/onboarding/SKILL.md
2. Run  skills/onboarding/scripts/onboard-rep.js
   ├── Uses: skills/fireflies-client → validate API key
   ├── Uses: skills/sfdc-client → lookup SFDC User ID by email
   └── Uses: skills/outlook-email → send welcome email
3. Output: New entry in config/config.json
```

### AUTX-2: Morning Briefing (Daily 6AM)

```
1. Read skills/morning-briefing/SKILL.md
2. Run  skills/morning-briefing/scripts/generate-briefings.js
   ├── Uses: skills/sfdc-client → query today's Events per rep
   ├── Uses: skills/sfdc-client → pull related Account/Contact data
   └── Uses: skills/outlook-email → send briefing email per rep
3. Template: templates/morning-briefing.md
```

### AUTX-3: Transcript Processing (Every 30 min)

```
1. Read skills/transcript-processor/SKILL.md
2. Run  skills/transcript-processor/scripts/process-transcripts.js
   ├── Phase 1 — Poll
   │   └── Uses: skills/fireflies-client → query recent transcripts per rep
   ├── Phase 2 — Extract
   │   ├── Uses: skills/sfdc-client → match attendees to Contacts/Accounts
   │   ├── Uses: skills/sfdc-client → load schema cache
   │   └── Uses: skills/field-extractor → Claude extraction prompt
   ├── Phase 3 — Approve
   │   ├── Uses: skills/outlook-email → send approval email
   │   └── Uses: skills/outlook-email → check inbox for replies
   ├── Phase 4 — Parse Replies
   │   └── Uses: skills/field-extractor → parse rep corrections
   └── Phase 5 — Log
       └── Uses: skills/sfdc-client → create/update Event record
3. Template: templates/approval-email.md
4. Ledger: config/ledger.json
```

### AUTX-4: Evening Digest (Daily 6PM)

```
1. Read skills/evening-digest/SKILL.md
2. Run  skills/evening-digest/scripts/generate-digest.js
   ├── Uses: skills/sfdc-client → query all Events logged today
   ├── Uses: skills/sfdc-client → query all scheduled Events today
   ├── Uses: skills/field-extractor → generate collaboration insights
   └── Uses: skills/outlook-email → send HTML digest to all reps + leadership
3. Template: templates/evening-digest.html
```

---

## Shared Skill Dependencies

```
onboarding ──────────► fireflies-client
                    ├► sfdc-client
                    └► outlook-email

morning-briefing ───► sfdc-client
                    └► outlook-email

transcript-processor ► fireflies-client
                    ├► sfdc-client
                    ├► field-extractor
                    └► outlook-email

evening-digest ─────► sfdc-client
                    ├► field-extractor
                    └► outlook-email
```

---

## Config Schema

See `config/config.json` for rep configuration and `config/sfdc_auth.json` for SFDC OAuth credentials. Both files must exist before any workflow can run. AUTX-1 onboarding creates rep entries. SFDC auth is a one-time manual setup.

## Error Handling

All skills follow the same error pattern:
1. Catch and log errors to `~/.autx/logs/{date}-{module}.log`
2. Non-fatal errors (single rep failure) → continue processing other reps, send alert
3. Fatal errors (SFDC auth failure, config missing) → halt workflow, send alert email to operator
4. Retry queue: failed SFDC writes go to `config/retry_queue.json`, retried on next AUTX-3 run
