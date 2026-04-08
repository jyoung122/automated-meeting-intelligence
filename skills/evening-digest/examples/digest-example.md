# Evening Digest Example

## Example: Tuesday, April 8, 2026

### Aggregated Data (4 reps)

| Rep | Scheduled | Logged | Gap | Deals Touched | Pipeline |
|-----|-----------|--------|-----|---------------|----------|
| Jane Smith | 3 | 3 | 0 | 3 | $850K |
| Tom Rivera | 3 | 3 | 0 | 2 | $320K |
| Mike Chen | 2 | 1 | 1 | 1 | $150K |
| Sarah Kim | 3 | 0 | 3 | 0 | $0 |

### Claude-Generated Collaboration Insight

**Input to Claude:**

```json
{
  "todays_meetings": [
    { "rep": "Jane Smith", "contact": "John Davis", "account": "Acme Corp", "topics": ["SAP integration", "Q3 budget"] },
    { "rep": "Tom Rivera", "contact": "Amy Wong", "account": "Acme Corp", "topics": ["procurement process", "vendor approval"] },
    { "rep": "Mike Chen", "contact": "Dev Kapoor", "account": "DataFlow", "topics": ["platform evaluation", "Nexus Corp comparison"] },
    { "rep": "Jane Smith", "contact": "Sarah Chen", "account": "GlobalTech", "topics": ["AI implementation", "integration timeline"] }
  ]
}
```

**Claude output:**

```json
{
  "collaboration_alerts": [
    {
      "type": "account_overlap",
      "reps": ["Jane Smith", "Tom Rivera"],
      "account": "Acme Corp",
      "insight": "Both engaging Acme Corp from different angles — Jane in Operations (John Davis) and Tom in Procurement (Amy Wong). Joint strategy session recommended to align messaging and avoid competing narratives.",
      "action": "Schedule 15-min Jane + Tom sync on Acme approach"
    },
    {
      "type": "warm_intro",
      "reps": ["Mike Chen", "Sarah Kim"],
      "insight": "Mike's contact at DataFlow mentioned evaluating the same platform Sarah demoed to Nexus Corp. Potential warm intro from Dev Kapoor at DataFlow to Nexus decision makers.",
      "action": "Mike to ask Dev for Nexus contact intro for Sarah"
    }
  ],
  "highlights": [
    "Jane uncovered $200K budget at Acme — largest new budget identified this week",
    "Tom advanced Apex Systems from Proposal to Negotiation stage",
    "3 technical demos scheduled for next week across the team"
  ]
}
```

### Resulting HTML Email (Simplified View)

```
Subject: 📊 Daily Sales Digest — Tuesday, April 8, 2026

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📊 DAILY SALES DIGEST
   Tuesday, April 8, 2026
   11 meetings scheduled | 7 logged | 6 deals touched

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🏆 ACTIVITY LEADERBOARD

  🟢 Jane Smith     3/3 logged   $850K pipeline   Top: Acme Corp discovery
  🟢 Tom Rivera     3/3 logged   $320K pipeline   Top: Apex Systems negotiation
  🟡 Mike Chen      1/2 logged   $150K pipeline   Top: DataFlow follow-up
  🔴 Sarah Kim      0/3 logged   —                ⏳ Processing...

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 PENDING LOGS

  Mike Chen — 1 meeting may still be processing:
    • 3:00 PM — Technical Review with CloudBase

  Sarah Kim — 3 meetings may still be processing:
    • 10:00 AM — Call with BrightPath
    • 1:00 PM — Demo with Nexus Corp
    • 3:30 PM — Follow-up with Redline

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

⭐ TODAY'S HIGHLIGHTS

  • Jane uncovered $200K budget at Acme — largest new budget this week
  • Tom advanced Apex Systems from Proposal → Negotiation
  • 3 technical demos scheduled for next week across the team

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

🤝 COLLABORATION OPPORTUNITIES

  Jane Smith ↔ Tom Rivera — ACME CORP
  Both engaging Acme from different angles. Jane in Operations
  (John Davis) and Tom in Procurement (Amy Wong). Consider a
  joint strategy session to align messaging.
  → Action: Schedule 15-min Jane + Tom sync on Acme approach

  Mike Chen → Sarah Kim — WARM INTRO
  Mike's contact at DataFlow mentioned evaluating the same
  platform Sarah demoed to Nexus Corp. Potential warm intro.
  → Action: Mike to ask Dev for Nexus contact intro for Sarah

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📅 TOMORROW'S SCHEDULE

  Jane Smith:   2 meetings
  Tom Rivera:   4 meetings ← busiest day
  Mike Chen:    1 meeting
  Sarah Kim:    3 meetings
                ──────────
  Total:        10 meetings across the team

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

  Powered by AUTX — Oak Ridge Automation
```
