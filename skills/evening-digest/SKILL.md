# AUTX-4: Evening Digest

## Purpose

Generates a company-wide HTML email summarizing the day's sales activity across all reps. Serves multiple purposes: compliance visibility, activity leaderboard, collaboration opportunities, and pipeline intelligence.

## Trigger

Claude Code Schedule — daily at 6:00 PM, Monday–Friday.

## Dependencies

- `skills/sfdc-client` — query all Events (logged and scheduled)
- `skills/field-extractor` — generate collaboration insights via Claude
- `skills/outlook-email` — send HTML digest

## Inputs

| Input | Source |
|-------|--------|
| Active rep list | `config/config.json` |
| All Events logged today | SFDC REST API |
| All Events scheduled today | SFDC REST API |
| Processing ledger | `config/ledger.json` |

## Recipients

- All active reps
- Manager / sales leadership
- CEO (configurable)

Configured in `config/config.json` under `settings.digest_recipients[]`.

## Workflow

1. Load active reps from config
2. Query SFDC for all Events created today (logged activity)
3. Query SFDC for all Events scheduled today (expected activity)
4. Cross-reference to identify gaps (scheduled but not logged)
5. Aggregate metrics per rep
6. Generate collaboration insights via Claude:
   - Multiple reps engaging same account
   - Cross-sell / warm intro opportunities from transcript data
   - Deals that advanced stages today
7. Compile HTML email using `templates/evening-digest.html`
8. Send to all recipients via `outlook-email/scripts/send-email.js`

## SFDC Queries

### Events Logged Today

```sql
SELECT Id, Subject, StartDateTime, OwnerId, Owner.Name,
       Who.Name, Who.Title,
       What.Name, What.Type,
       Deal_Stage__c, Budget__c, Next_Steps__c,
       Meeting_Outcome__c, Engagement_Score__c,
       CreatedDate
FROM Event
WHERE CreatedDate = TODAY
  AND OwnerId IN ({all_rep_sfdc_ids})
ORDER BY Owner.Name, StartDateTime
```

### Events Scheduled Today (for gap detection)

```sql
SELECT Id, Subject, StartDateTime, OwnerId, Owner.Name
FROM Event
WHERE StartDateTime >= {today_start_utc}
  AND StartDateTime <= {today_end_utc}
  AND OwnerId IN ({all_rep_sfdc_ids})
ORDER BY Owner.Name, StartDateTime
```

### Deals Advanced Today

```sql
SELECT Id, Name, StageName, Amount, Owner.Name,
       Account.Name, LastModifiedDate
FROM Opportunity
WHERE LastModifiedDate = TODAY
  AND StageName != null
  AND OwnerId IN ({all_rep_sfdc_ids})
ORDER BY Amount DESC
```

## HTML Email Sections

### Section 1: Activity Leaderboard

| Rep | Meetings Logged | Deals Touched | Pipeline Influenced | Top Activity |
|-----|----------------|---------------|-------------------|--------------|
| 🟢 Jane Smith | 4 | 3 | $850K | Discovery — Acme Corp |
| 🟢 Tom Rivera | 3 | 2 | $320K | Demo — Apex Systems |
| 🟡 Mike Chen | 1 | 1 | $150K | Follow-up — DataFlow |
| 🔴 Sarah Kim | 0 | 0 | — | *(3 meetings scheduled, not yet logged)* |

**Color indicators:**
- 🟢 Green: Meetings logged ≥ scheduled meetings
- 🟡 Yellow: Some meetings logged, some pending
- 🔴 Red: No meetings logged despite scheduled activity

### Section 2: Gap Report

Framed constructively — not punitive.

```
📋 Pending Logs

Sarah Kim — 3 meetings may still be processing:
  • 10:00 AM — Call with BrightPath (scheduled)
  • 1:00 PM — Demo with Nexus Corp (scheduled)  
  • 3:30 PM — Follow-up with Redline (scheduled)
```

### Section 3: Today's Highlights

- Key deals that advanced stages
- Largest budgets uncovered
- New opportunities created
- Notable action items across the team

### Section 4: Collaboration Opportunities

Claude-generated insights based on the day's data:

```
🤝 Collaboration Alerts

• Jane Smith and Tom Rivera are both engaging contacts at Acme Corp.
  Jane met with John Davis (VP Ops) while Tom has an open opportunity 
  with their procurement team. Consider a joint strategy session.

• Mike Chen's contact at DataFlow mentioned evaluating "the same platform 
  Sarah Kim demo'd to Nexus Corp." Potential warm intro opportunity.
```

### Section 5: Tomorrow Preview

```
📅 Tomorrow's Schedule

Jane Smith:  2 meetings
Tom Rivera:  4 meetings (busy day — highest volume)
Mike Chen:   1 meeting
Sarah Kim:   3 meetings
             ─────────
Total:       10 meetings across the team
```

### Footer

```
Powered by AUTX — Oak Ridge Automation
View full dashboard in Salesforce: [link]
```

## HTML Styling Guidelines

- Max width: 600px (email client compatibility)
- Single column layout
- Inline CSS only (no external stylesheets)
- Web-safe fonts: Arial, Helvetica, sans-serif
- Brand colors: use Oak Ridge palette where appropriate
  - Primary green: #34a85a
  - Dark text: #333333
  - Light background: #f9f9fa
  - Accent blue: #6495ed
- Tables: use HTML tables for layout (email client compatibility)
- Test rendering in Outlook, Gmail, and Apple Mail

## Error Handling

| Error | Action |
|-------|--------|
| SFDC query fails | Send digest with available data, note data may be incomplete |
| No activity for any rep | Send minimal digest noting "quiet day" — still valuable signal |
| Claude insights generation fails | Send digest without Section 4, log error |
| Email send fails | Retry once, then log error and alert operator |

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `digest_recipients` | All active reps + operator | Who receives the digest |
| `digest_include_leadership` | true | CC manager/CEO |
| `digest_show_gap_report` | true | Include the gap/compliance section |
| `digest_collaboration_insights` | true | Generate Claude-powered collab alerts |
