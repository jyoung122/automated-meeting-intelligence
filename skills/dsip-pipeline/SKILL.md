# DSIP Pipeline

## Purpose

Diamanti Sales Intelligence Pipeline. Automates meeting transcript ingestion, structured data extraction, demo tracking, weekly pod recommendations, and digest delivery for Diamanti's sales pod organisation.

Adapts the AUTX architecture for Diamanti's context: pod-based execution teams, 75 Fusion X demo target per month, open item tracking in Compass, and AI-driven meeting recommendations.

## Trigger

| Phase | Schedule |
|-------|----------|
| Ingest + Extract | Every 2 hours, 7 AM–7 PM, Monday–Friday |
| Recommend | Every Monday at 6:00 AM |
| Digest | Every Monday at 7:00 AM |

## Dependencies

- `skills/fireflies-client` — transcript polling and retrieval
- `skills/outlook-email` — digest email delivery
- `skills/compass-client` — CRM sync (stub until Jared provides API details)

## Inputs

| Input | Source |
|-------|--------|
| Pod roster + Fireflies API keys | `config/dsip-config.json` |
| Processed meeting history | `config/dsip-ledger.json` |
| Pod state (demo counts, open items) | `config/dsip-state.json` |

## Five-Phase Workflow

### Phase 1: Ingest

**Script:** `scripts/run-pipeline.js --phase ingest`

1. Load `config/dsip-config.json` — pod roster, rep Fireflies API keys
2. For each active rep:
   a. Call `fireflies-client/scripts/list-transcripts.js --key {key} --limit 20 --since {24h ago}`
   b. Cross-reference each transcript ID against `config/dsip-ledger.json`
   c. Skip transcripts already in ledger (any status)
   d. Skip meetings shorter than 2 minutes
3. Write new transcript IDs to ledger with status `pending_extract`
4. Output list of new transcript IDs for Phase 2

**Skip criteria:**
- Transcript already in ledger
- Duration < 120 seconds
- No external attendees (if config `skip_internal_only: true`)

### Phase 2: Extract

**Handled by Claude Code — no script required.**

For each transcript ID with status `pending_extract`:

1. Call `fireflies-client/scripts/get-transcript.js --key {rep_key} --id {transcript_id}`
2. Read the full transcript (sentences + summary + attendees)
3. Extract the following structured data using the prompt template below
4. Call `scripts/update-state.js --op add-meeting` with the extracted JSON
5. The script updates the ledger and pod state

**Extraction Prompt Template:**
```
You are analyzing a sales meeting transcript for Diamanti's pod-based sales team.

Meeting: {title}
Date: {date}
Duration: {duration_minutes} minutes
Attendees: {attendees_list}

Fireflies Summary:
Action Items: {summary.action_items}
Overview: {summary.overview}
Topics: {summary.topics_discussed}

Transcript (speaker-labeled sentences):
{sentences}

Extract the following as JSON:

{
  "attendees": [{ "name": "string", "role": "string", "company": "string" }],
  "action_items": [{ "description": "string", "owner": "string", "due_date": "YYYY-MM-DD or null" }],
  "demo_status": "completed" | "requested" | "scheduled" | "none",
  "had_agenda": true | false,
  "had_recap": true | false,
  "next_steps": [{ "description": "string", "owner": "string" }],
  "key_accounts_mentioned": ["account name"],
  "open_items": [{ "description": "string", "owner": "string", "due_date": "YYYY-MM-DD or null" }]
}

Rules:
- demo_status "completed" = a Fusion X demo was delivered in this meeting
- demo_status "requested" = prospect asked for a demo
- demo_status "scheduled" = demo was booked for a future date
- had_agenda: true if participants referenced an agenda at meeting start
- had_recap: true if a written recap was sent or referenced
- Return ONLY valid JSON. No markdown, no explanation.
```

### Phase 3: Track

**Script:** `scripts/run-pipeline.js --phase track`

1. Query ledger for meetings extracted this cycle
2. Aggregate per-pod:
   - Demo count for current month (sum of demo_status = 'completed')
   - Open items (count, overdue count)
   - Meeting quality compliance (% had_agenda, % had_recap)
3. Update `config/dsip-state.json` with latest pod snapshots

### Phase 4: Recommend

**Handled by Claude Code — no script required.**

Runs every Monday at 6:00 AM. For each pod:

1. Call `scripts/run-pipeline.js --phase get-pod-context --pod {pod_id}` to get structured context
2. Generate recommendations using the prompt template below
3. Call `scripts/update-state.js --op set-recommendations --pod {pod_id}` with the output

**Recommendation Prompt Template:**
```
You are a sales operations analyst for Diamanti, a Kubernetes infrastructure company.

Pod: {pod_name}
Pod Members: {member_names}
Demo target: 75 Fusion X demos per month
Current MTD demo count: {demo_count}
Days remaining in month: {days_remaining}
Days since last demo: {days_since_last_demo}

Account activity (last 30 days):
{accounts_json}
(Fields: account_name, last_touch_date, last_meeting_title, has_open_demo_request)

Open items (unresolved):
{open_items_json}
(Fields: description, owner, due_date, days_overdue)

Recent meetings (last 2 weeks):
{recent_meetings_json}
(Fields: title, date, attendees, demo_status, action_items_count)

Generate the top 5 priority actions this pod should take this week to drive toward the demo target. Be specific about:
- Which account to follow up with (and why)
- What the next action should be
- Who on the pod should own it

Return JSON array:
[
  {
    "priority": 1,
    "action": "string (specific action to take)",
    "account": "string (account name)",
    "contact": "string (contact name if known)",
    "reason": "string (why this is the priority)",
    "owner": "string (pod member best suited)"
  }
]

Return ONLY valid JSON. No markdown.
```

### Phase 5: Digest

**Script:** `scripts/run-pipeline.js --phase digest`

**Handled by Claude Code + script.**

Runs every Monday at 7:00 AM.

For each pod:
1. Load recommendations and metrics from `config/dsip-state.json`
2. Claude formats the digest email (plain text, per email best practices in CONVENTIONS.md)
3. Script sends via `outlook-email/scripts/send-email.js` to pod lead

For the manager rollup:
1. Claude aggregates all-pod metrics and highlights
2. Script sends to manager email from `config/dsip-config.json`

**Digest format (plain text):**
```
☀️ Pod {name} — Week of {date}

━━━ Demo Progress ━━━━━━━━━━━━━━━━━
Target:  75 demos/month
MTD:     {count} completed  ({pct}%)
Needed:  {remaining} in {days} days

━━━ This Week's Priorities ━━━━━━━
1. {action}  →  {owner}
   {reason}

2. {action}  →  {owner}
   {reason}

... (top 5)

━━━ Open Items at Risk ━━━━━━━━━━━
{overdue_items or "None — great job!"}

━━━ Meeting Quality ━━━━━━━━━━━━━━
Agendas:  {pct}%   Recaps:  {pct}%

— DSIP
```

## Output

- `config/dsip-ledger.json` — updated after each ingest + extract cycle
- `config/dsip-state.json` — updated after track + recommend
- Digest emails to pod leads and manager

## Error Handling

| Error | Action |
|-------|--------|
| Fireflies key invalid for a rep | Log `[ERROR]`, mark rep `auth_error` in config, skip rep, continue |
| Transcript has no sentences | Skip, log as `empty_transcript` in ledger |
| Extraction returns no action items | Log normally — zero action items is valid |
| Compass sync unavailable | Log warning, continue (sync is optional for v1) |
| Email send fails | Log error, retry once; if still fails, log to `~/.autx/logs/{date}-dsip.log` |
| No pod leads configured | Log warning, skip digest for that pod |

## Configuration

`config/dsip-config.json` — see `config/dsip-config.example.json` for full schema.

Key fields:

| Setting | Description |
|---------|-------------|
| `pods[].pod_id` | Unique pod identifier |
| `pods[].pod_name` | Display name |
| `pods[].lead_email` | Digest recipient |
| `pods[].members[].fireflies_api_key` | Per-rep Fireflies key |
| `system.demo_target_monthly` | Monthly demo target (default: 75) |
| `system.manager_email` | Manager rollup recipient |
| `system.skip_internal_only` | Skip meetings with no external attendees |

## Compass Integration

Compass sync (writing open items and demo events to the CRM) is a stub in v1. See `skills/compass-client/SKILL.md` for what needs to be configured. The pipeline runs fully without it — Compass sync adds to SFDC logging but is not required for recommendations or digests.
