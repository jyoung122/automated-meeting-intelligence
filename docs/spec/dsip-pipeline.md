# DSIP Pipeline — Technical Reference

How the Diamanti Sales Intelligence Pipeline works end-to-end: data flow, phase details, schedule setup, and how to test each stage independently.

---

## What DSIP Does

Jared's job is to make sure Diamanti's sales pods hit 75 Fusion X demos per month. To do that, he needs to:
1. Know what meetings are happening
2. Know what came out of those meetings (demos completed, action items, follow-ups)
3. Know what each pod should do next to drive toward the target
4. Get that information to pod leads before their week starts

DSIP automates all four steps. It reads from Fireflies (meeting data), extracts structured intelligence via Claude, tracks pod-level metrics, generates prioritised recommendations, and delivers a Monday morning digest.

---

## Data Flow

```
Fireflies API
     │
     │  GraphQL (per rep key)
     ▼
fireflies-client
  list-transcripts.js       ← "what meetings happened since last poll?"
  get-transcript.js         ← "give me the full transcript for meeting X"
     │
     ▼
DSIP Phase 1: Ingest
  run-pipeline.js --phase ingest
  → deduplicate against dsip-ledger.json
  → write new transcript IDs to ledger (status: pending_extract)
     │
     ▼
DSIP Phase 2: Extract  (Claude Code handles this)
  Claude reads each transcript
  → extracts attendees, action_items, demo_status, had_agenda, had_recap, next_steps, open_items
  → calls update-state.js --op add-meeting
  → ledger entry status: extracted
     │
     ▼
DSIP Phase 3: Track
  run-pipeline.js --phase track
  → aggregates per-pod: demos MTD, open items, compliance rates
  → updates dsip-state.json
     │
     ▼
DSIP Phase 4: Recommend  (Claude Code handles this)
  run-pipeline.js --phase get-pod-context --pod {id}
  → outputs structured JSON context (accounts, open items, recent meetings)
  Claude reads context → generates top-5 actions per pod
  → calls update-state.js --op set-recommendations
     │
     ▼
DSIP Phase 5: Digest
  run-pipeline.js --phase digest
  → formats plain-text email per pod (demo progress, priorities, open items, compliance)
  → calls outlook-email/send-email.js for each pod lead
  → sends manager rollup to system.manager_email
     │
     ▼
Outlook (macOS)
  → Pod lead receives Monday digest
  → Manager receives rollup
```

---

## Phase Reference

### Phase 1: Ingest

**Script:** `node skills/dsip-pipeline/scripts/run-pipeline.js --phase ingest`

**What it does:**
- Reads `config/dsip-config.json` for the pod roster
- For each active rep, calls Fireflies to get meetings from the past `poll_lookback_hours` (default 24h)
- Compares each transcript ID against `config/dsip-ledger.json`
- Skips: already processed, duration < `min_meeting_duration_sec`, internal-only meetings
- Writes new transcripts to the ledger with `status: pending_extract`
- Prints a JSON list of new transcripts to stdout — this is what Claude Code reads to kick off Phase 2

**What to check if it's not working:**
- `node skills/fireflies-client/scripts/validate-key.js --key "YOUR_KEY"` — confirms the key is valid
- Check `config/dsip-ledger.json` to see if meetings are being written
- Run with `console.log` of the Fireflies API response if no meetings are appearing

---

### Phase 2: Extract

**Executed by Claude Code** (not a standalone script you call directly).

When you tell Claude Code `run dsip extract for pod-001`, or the schedule fires, Claude Code:
1. Reads the pending transcript IDs from the ledger
2. Calls `get-transcript.js` for each one
3. Reads the transcript content (sentences, summary, attendees)
4. Applies the extraction prompt from `skills/dsip-pipeline/SKILL.md`
5. Produces structured JSON matching `skills/dsip-pipeline/examples/sample-extraction.json`
6. Calls `update-state.js --op add-meeting` to persist

**To test without hitting Fireflies:** Pass `skills/dsip-pipeline/examples/sample-transcript.json` to Claude Code:
```
Read skills/dsip-pipeline/examples/sample-transcript.json and extract using the DSIP extraction prompt in skills/dsip-pipeline/SKILL.md. Show me the output.
```

The output should match `skills/dsip-pipeline/examples/sample-extraction.json`.

---

### Phase 3: Track

**Script:** `node skills/dsip-pipeline/scripts/run-pipeline.js --phase track`

Reads `config/dsip-ledger.json` and aggregates per-pod metrics into `config/dsip-state.json`:

| Metric | How Calculated |
|--------|---------------|
| `demo_count_mtd` | Count of meetings where `demo_status = "completed"` this calendar month |
| `open_items_total` | Count of `open_items` across all extracted meetings (status ≠ "closed") |
| `open_items_overdue` | Open items where `due_date < today` |
| `compliance_agenda_pct` | Percentage of last-30-day meetings where `had_agenda = true` |
| `compliance_recap_pct` | Percentage of last-30-day meetings where `had_recap = true` |

---

### Phase 4: Recommend

**Executed by Claude Code.**

Tell Claude Code: `run dsip recommendations for all pods`

For each pod:
1. Calls `run-pipeline.js --phase get-pod-context --pod {pod_id}` to get structured JSON
2. Applies the recommendation prompt from `skills/dsip-pipeline/SKILL.md`
3. Produces 5 prioritised actions: account, contact, action, reason, owner
4. Calls `update-state.js --op set-recommendations --pod {pod_id}`

**What a good recommendation looks like:**
```json
{
  "priority": 1,
  "action": "Schedule technical deep dive",
  "account": "Starburst Analytics",
  "contact": "David Chen (VP Infrastructure)",
  "reason": "Demo completed 2026-04-11 but no follow-up meeting booked. Demo request at risk of going cold.",
  "owner": "Jane Smith"
}
```

---

### Phase 5: Digest

**Script:** `node skills/dsip-pipeline/scripts/run-pipeline.js --phase digest`

Reads recommendations and metrics from `config/dsip-state.json`, formats plain-text emails, sends via macOS Outlook.

**Pod lead email format:**
```
☀️ Pod Alpha — Week of April 14, 2026

━━━ Demo Progress ━━━━━━━━━━━━━━━━━
Target:   75 demos/month
MTD:      12 completed  (16%)
Needed:   63 more this month

━━━ This Week's Priorities ━━━━━━━
1. Schedule technical deep dive with David Chen  →  Jane Smith
   Demo completed April 11 but no follow-up meeting booked

... (top 5)

━━━ Open Items at Risk ━━━━━━━━━━━
⚠️  2 overdue item(s) — check with pod members

━━━ Meeting Quality ━━━━━━━━━━━━━━
Agendas:  85%   Recaps:  70%

— DSIP
```

To send only one pod's digest: `npm run dsip:digest -- --pod pod-001`

To preview without sending: `npm run dsip:test`

---

## Schedule Setup

To run DSIP automatically, add schedule entries to your Claude Code configuration.

**Recommended schedule:**

| Frequency | Command | When |
|-----------|---------|------|
| Every 2 hours (7 AM–7 PM weekdays) | `run dsip ingest and extract` | Keeps meeting data current throughout the day |
| Monday 6:00 AM | `run dsip recommendations for all pods` | Before pod standups |
| Monday 7:00 AM | `run dsip digest` | Pod leads see priorities before 8 AM |

In Claude Code, schedules are configured in `.claude/settings.json`. The exact syntax is documented in Claude Code's settings guide. A typical entry looks like:

```json
{
  "schedules": [
    {
      "cron": "0 */2 7-19 * * 1-5",
      "prompt": "Read skills/dsip-pipeline/SKILL.md and run phases 1 and 2 (ingest and extract) for all pods."
    },
    {
      "cron": "0 0 6 * * 1",
      "prompt": "Read skills/dsip-pipeline/SKILL.md and run phase 4 (recommend) for all pods."
    },
    {
      "cron": "0 0 7 * * 1",
      "prompt": "Run node skills/dsip-pipeline/scripts/run-pipeline.js --phase digest"
    }
  ]
}
```

---

## Testing Each Phase Independently

```bash
# Validate a Fireflies API key
node skills/fireflies-client/scripts/validate-key.js --key "YOUR_KEY"

# List recent transcripts
node skills/fireflies-client/scripts/list-transcripts.js --key "YOUR_KEY" --since "2026-04-01"

# Test ingest (writes to ledger)
npm run dsip:ingest

# Test ingest without writing anything
npm run dsip:test

# Get pod context for recommendation prompt
node skills/dsip-pipeline/scripts/run-pipeline.js --phase get-pod-context --pod pod-001

# Send a test email (requires macOS Outlook running)
node skills/outlook-email/scripts/send-email.js \
  --to "your-email@company.com" \
  --subject "DSIP test" \
  --body "If you receive this, Outlook email is working."

# Test digest without sending
npm run dsip:test
```

---

## Log Output Format

All pipeline scripts log to stdout using this format:

```
[LEVEL] [MODULE] [context] Message
```

Examples:
```
[INFO]  [dsip-pipeline] [pod-001] Polling Fireflies for Jane Smith
[INFO]  [dsip-pipeline] Ingest complete: 3 new transcripts queued
[WARN]  [dsip-pipeline] [pod-002] No lead_email configured — skipping digest
[ERROR] [dsip-pipeline] [pod-001] Fireflies auth error for Tom Rivera — mark api key invalid
```

In scheduled mode, Claude Code logs to `~/.autx/logs/{date}-dsip.log`.
