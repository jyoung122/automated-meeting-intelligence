# AUTX-3: Transcript Processor

## Purpose

Core pipeline module. Polls Fireflies for completed meeting transcripts, extracts structured SFDC Event field data via Claude, sends approval emails to reps, parses replies, and writes records to Salesforce.

## Trigger

Claude Code Schedule — every 30 minutes, 8 AM–6 PM, Monday–Friday.

## Dependencies

- `skills/fireflies-client` — poll for new transcripts
- `skills/sfdc-client` — match attendees, load schema, write Events
- `skills/field-extractor` — Claude extraction + reply parsing
- `skills/outlook-email` — send approval emails, read replies

## Inputs

| Input | Source |
|-------|--------|
| Active rep list + Fireflies API keys | `config/config.json` |
| SFDC Event field schema | `config/schema_cache.json` |
| Processing history | `config/ledger.json` |

## Five-Phase Workflow

### Phase 1: Poll Fireflies

For each active rep:

1. Load rep's Fireflies API key from config
2. Call `fireflies-client/scripts/list-transcripts.js` with:
   - Date filter: last 24 hours (catches retries)
   - Limit: 10 transcripts per rep
3. Cross-reference each transcript ID against `config/ledger.json`
4. Queue only unprocessed transcripts

**Skip criteria:**
- Transcript already in ledger (any status)
- Meeting duration < 2 minutes (likely accidental joins)
- No external attendees (internal-only meetings — configurable)

### Phase 2: Extract Fields

For each queued transcript:

1. Pull full transcript data via `fireflies-client/scripts/get-transcript.js`:
   - Sentences with speaker labels
   - Summary (keywords, action items, overview, topics)
   - Meeting attendees with emails
   - Duration and metadata
2. Match attendees to SFDC records:
   - Call `sfdc-client/scripts/match-attendees.js` with attendee emails
   - Returns: Contact IDs, Account IDs, Opportunity IDs (if linked)
   - If no match: flag for manual linkage
3. Load SFDC Event field schema from `config/schema_cache.json`
4. Build extraction prompt:
   - Call `field-extractor/scripts/build-prompt.js` with schema + transcript + SFDC context
5. Execute Claude extraction:
   - Call `field-extractor/scripts/extract-fields.js`
   - Returns: JSON with field values + confidence scores
6. Validate extracted values:
   - Picklist values must match valid options
   - Required fields must be non-null
   - Dates must be valid ISO 8601
   - Currency values must be numeric

### Phase 3: Send Approval Email

For each successfully extracted transcript:

1. Format extracted fields using `templates/approval-email.md`
2. Include:
   - Meeting title, date, duration, participants
   - All 25 extracted fields with values
   - Low-confidence fields flagged with ⚠️
   - Instructions: reply "approved" or reply with corrections
3. Send via `outlook-email/scripts/send-email.js`
4. Write ledger entry with status `pending_approval`

### Phase 4: Parse Replies

On each schedule run, also check for outstanding approvals:

1. Load ledger entries with status `pending_approval`
2. For each pending entry:
   a. Check Outlook inbox for replies from that rep to that approval email
   b. If reply found:
      - If approval language ("approved", "looks good", "yes", "lgtm", "ok", "good", "confirm"):
        → Set status `approved`
      - If correction language:
        → Call `field-extractor/scripts/parse-corrections.js` with reply text + current fields
        → Update fields with corrections
        → Set status `approved`
   c. If no reply and timeout exceeded (default 4 hours):
      → Set status `auto_approved`
   d. If no reply and timeout not exceeded:
      → Skip, check again next run

### Phase 5: Log to SFDC

For each entry with status `approved` or `auto_approved`:

1. Build SFDC Event payload from extracted (and possibly corrected) fields
2. Call `sfdc-client/scripts/create-event.js` with payload
3. On success:
   - Update ledger with `sfdc_event_id` and status `logged`
   - Send confirmation email to rep with SFDC link
4. On failure:
   - If validation error: retry with null values for failing fields
   - If auth error: refresh token and retry once
   - If persistent failure: add to `config/retry_queue.json`

## Output

- SFDC Event records created for each processed transcript
- Approval/confirmation emails to reps
- Updated `config/ledger.json`

## Error Handling

| Error | Action |
|-------|--------|
| Fireflies key invalid for a rep | Mark rep `auth_error`, skip, alert operator |
| Transcript has no sentences/text | Skip, log as `empty_transcript` in ledger |
| Claude extraction returns all nulls | Log with `extraction_failed`, alert operator |
| Average confidence < 0.5 | Log anyway, flag prominently in approval email |
| SFDC attendee match returns 0 contacts | Log without WhoId, flag in approval email |
| SFDC write validation error | Retry without failing fields, log partial write |
| Outlook reply parse ambiguous | Treat as "no reply yet", wait for timeout |

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `autx3_polling_interval_min` | 30 | How often the schedule runs |
| `autx3_auto_log_timeout_hours` | 4 | Hours before auto-approving without reply |
| `autx3_min_meeting_duration_sec` | 120 | Skip transcripts shorter than this |
| `autx3_skip_internal_only` | true | Skip meetings with no external attendees |
| `autx3_confidence_warn_threshold` | 0.5 | Flag fields below this confidence |
