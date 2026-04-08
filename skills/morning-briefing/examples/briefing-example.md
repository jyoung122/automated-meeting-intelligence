# Morning Briefing Example

## Example: Jane Smith — April 8, 2026

### SFDC Query Results (3 meetings)

```json
[
  {
    "Id": "00Uxx000001abc",
    "Subject": "Discovery Call — Acme Corp",
    "StartDateTime": "2026-04-08T14:00:00.000+0000",
    "EndDateTime": "2026-04-08T14:45:00.000+0000",
    "Who": { "Name": "John Davis", "Title": "VP Operations", "Email": "jdavis@acme.com" },
    "What": { "Name": "Acme Platform Upgrade", "Type": "Opportunity" },
    "Description": "Follow up on Q3 budget discussion"
  },
  {
    "Id": "00Uxx000001def",
    "Subject": "Technical Demo — GlobalTech",
    "StartDateTime": "2026-04-08T15:30:00.000+0000",
    "EndDateTime": "2026-04-08T16:30:00.000+0000",
    "Who": { "Name": "Sarah Chen", "Title": "CTO", "Email": "schen@globaltech.com" },
    "What": { "Name": "GlobalTech AI Implementation", "Type": "Opportunity" },
    "Description": "Prepare integration timeline walkthrough"
  },
  {
    "Id": "00Uxx000001ghi",
    "Subject": "Intro Call — NewCo",
    "StartDateTime": "2026-04-08T17:00:00.000+0000",
    "EndDateTime": "2026-04-08T17:30:00.000+0000",
    "Who": { "Name": "Mike Torres", "Title": "Director of IT", "Email": "mtorres@newco.io" },
    "What": null,
    "Description": null
  }
]
```

### Opportunity Context (Enriched)

```json
{
  "Acme Platform Upgrade": {
    "StageName": "Qualification",
    "Amount": 200000,
    "CloseDate": "2026-06-30",
    "NextStep": "Budget approval by May 1"
  },
  "GlobalTech AI Implementation": {
    "StageName": "Proposal",
    "Amount": 450000,
    "CloseDate": "2026-07-15",
    "NextStep": "Technical demo then SOW review"
  }
}
```

### Generated Email

```
To: jane.smith@company.com
Subject: ☀️ Your meetings today — Tuesday, April 8

Hi Jane,

Here's your schedule for today:

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

10:00 AM — Discovery Call — Acme Corp
  Contact:     John Davis (VP Operations) — jdavis@acme.com
  Account:     Acme Corp
  Opportunity: Acme Platform Upgrade
               Stage: Qualification | Amount: $200,000 | Close: Jun 30
  Next Step:   Budget approval by May 1
  Agenda:      Follow up on Q3 budget discussion
  Last Met:    Mar 22 — "Initial discovery, identified integration pain points"

11:30 AM — Technical Demo — GlobalTech
  Contact:     Sarah Chen (CTO) — schen@globaltech.com
  Account:     GlobalTech Inc
  Opportunity: GlobalTech AI Implementation
               Stage: Proposal | Amount: $450,000 | Close: Jul 15
  Next Step:   Technical demo then SOW review
  Agenda:      Prepare integration timeline walkthrough

1:00 PM — Intro Call — NewCo
  Contact:     Mike Torres (Director of IT) — mtorres@newco.io
  Account:     NewCo
  Opportunity: None linked
  Agenda:      No agenda provided

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

3 meetings today. Fireflies will auto-capture your transcripts.
Your SFDC records will be updated automatically after each call.

— AUTX
```
