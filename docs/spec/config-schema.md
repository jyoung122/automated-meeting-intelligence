# Config File Schema Reference

All runtime configuration lives in `config/`. These files are gitignored — they contain API keys and live state that must never be committed to version control.

The only file that IS committed is `config/dsip-config.example.json` — the template Jared copies to create his real config.

---

## DSIP Config Files

### `config/dsip-config.json`

Created by copying `config/dsip-config.example.json` and filling in real values. This is the master config Jared edits.

```json
{
  "pods": [
    {
      "pod_id": "pod-001",
      "pod_name": "Pod Alpha",
      "lead_email": "pod-lead@diamanti.com",
      "active": true,
      "members": [
        {
          "name": "Jane Smith",
          "email": "jane.smith@diamanti.com",
          "fireflies_api_key": "ff-key-here",
          "active": true
        }
      ]
    }
  ],
  "system": {
    "demo_target_monthly": 75,
    "manager_email": "manager@diamanti.com",
    "min_meeting_duration_sec": 120,
    "skip_internal_only": true,
    "poll_lookback_hours": 24,
    "recommendation_day": "monday",
    "recommendation_hour": 6,
    "digest_hour": 7
  },
  "compass": {
    "platform": "TBD",
    "api_url": "",
    "api_key": ""
  }
}
```

#### Field Reference

**`pods[]`** — Array of pod configurations.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `pod_id` | string | Yes | Unique identifier. Use `pod-001`, `pod-002`, etc. Never change once set — the ledger keys on this. |
| `pod_name` | string | Yes | Display name shown in digest emails |
| `lead_email` | string | Yes | Receives the Monday morning digest |
| `active` | boolean | No | Set `false` to pause a pod without deleting it. Defaults to `true`. |

**`pods[].members[]`** — Each sales rep in the pod.

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `name` | string | Yes | Display name |
| `email` | string | Yes | Rep's work email (used for internal meeting detection) |
| `fireflies_api_key` | string | Yes | From Fireflies: Settings → Integrations → Developer. If missing or wrong, that rep's meetings are skipped. |
| `active` | boolean | No | Set `false` to pause without removing. Defaults to `true`. |

**`system`** — Pipeline-wide settings.

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `demo_target_monthly` | number | 75 | Monthly Fusion X demo target for the entire organisation |
| `manager_email` | string | — | Receives the manager rollup every Monday. Optional — leave blank to skip. |
| `min_meeting_duration_sec` | number | 120 | Skip meetings shorter than this (e.g., accidental joins, cancelled calls) |
| `skip_internal_only` | boolean | true | Skip meetings where all attendees share the same email domain as the rep (internal calls) |
| `poll_lookback_hours` | number | 24 | How far back to look for new meetings on each ingest run |
| `recommendation_day` | string | "monday" | Day of week for the recommendation + digest cycle |
| `recommendation_hour` | number | 6 | Hour (24h, local time) to generate recommendations |
| `digest_hour` | number | 7 | Hour (24h, local time) to send digest emails |

**`compass`** — CRM integration (stub for now).

| Field | Type | Description |
|-------|------|-------------|
| `platform` | string | Platform identity: `"salesforce"`, `"hubspot"`, or `"custom"`. TBD until Jared confirms. |
| `api_url` | string | Base URL for the Compass API |
| `api_key` | string | Auth credential for Compass |

---

### `config/dsip-ledger.json`

**Do not edit manually.** Managed entirely by `run-pipeline.js`.

Tracks every meeting that has been processed. The pipeline checks this before ingesting to avoid processing the same transcript twice.

```json
{
  "meetings": {
    "tt_abc123": {
      "transcript_id": "tt_abc123",
      "pod_id": "pod-001",
      "rep_email": "jane@diamanti.com",
      "title": "Fusion X Demo — Starburst Analytics",
      "date": 1744646400000,
      "status": "extracted",
      "ingested_at": "2026-04-11T08:00:00Z",
      "extracted_at": "2026-04-11T08:05:00Z",
      "attendees": [...],
      "action_items": [...],
      "demo_status": "completed",
      "had_agenda": true,
      "had_recap": true,
      "next_steps": [...],
      "key_accounts_mentioned": ["Starburst Analytics"],
      "open_items": [...]
    }
  }
}
```

**Meeting status values:**

| Status | Meaning |
|--------|---------|
| `pending_extract` | Ingested, queued for Claude extraction |
| `extracted` | Extraction complete, data written |
| `error` | Something went wrong — see logs |

**To reprocess a meeting:** Remove its entry from `meetings` and run ingest again. The pipeline will re-queue it.

---

### `config/dsip-state.json`

**Do not edit manually.** Managed by `run-pipeline.js` and `update-state.js`.

Stores current pod metrics and the latest recommendations. Rebuilt on each track + recommend cycle.

```json
{
  "pods": {
    "pod-001": {
      "pod_name": "Pod Alpha",
      "demo_count_mtd": 12,
      "demo_target": 75,
      "open_items_total": 8,
      "open_items_overdue": 2,
      "compliance_agenda_pct": 85,
      "compliance_recap_pct": 70,
      "last_tracked_at": "2026-04-11T08:10:00Z",
      "recommendations": [
        {
          "priority": 1,
          "action": "Schedule technical deep dive with VP of Infrastructure David Chen at Starburst Analytics",
          "account": "Starburst Analytics",
          "contact": "David Chen",
          "reason": "Demo completed 2026-04-11 but no follow-up meeting booked. Open item overdue.",
          "owner": "Jane Smith"
        }
      ],
      "recommendations_generated_at": "2026-04-14T06:00:00Z"
    }
  },
  "last_ingest": "2026-04-11T10:00:00Z",
  "last_recommendation_week": "2026-04-14"
}
```

---

## AUTX Config Files

These are only needed if running the AUTX (Salesforce) pipeline.

### `config/config.json`

Master config for the AUTX system. See `skills/sfdc-client/SKILL.md` for the complete schema.

Key sections:
- `reps[]` — list of sales reps with Fireflies keys and Salesforce user IDs
- `system` — pipeline settings (polling interval, auto-approve timeout, confidence threshold)

### `config/sfdc_auth.json`

Salesforce OAuth credentials. See `skills/sfdc-client/SKILL.md`.

Contains: `instance_url`, `client_id`, `client_secret`, `refresh_token`, `access_token`, `token_expires_at`.

### `config/schema_cache.json`

Cached Salesforce Event field schema. Auto-generated by `npm run refresh-schema`. Contains the field list that Claude uses to build extraction prompts.

Never edit manually. Run `npm run refresh-schema` to update it.

### `config/ledger.json`

AUTX equivalent of `dsip-ledger.json`. Tracks AUTX-3 transcript processing state. Never edit manually.

---

## Config Security

All files in `config/` except `dsip-config.example.json` and `.gitkeep` are in `.gitignore`. If you ever run `git status` and see a config file listed as untracked or modified — **do not commit it**. It contains API keys that would be exposed in the git history permanently.

If you accidentally commit a secret:
1. Rotate the key immediately (generate a new one from Fireflies/Salesforce)
2. Use `git filter-branch` or BFG Repo Cleaner to remove it from history
3. Force-push the cleaned history

The safest approach: never `git add config/` — always name specific files.
