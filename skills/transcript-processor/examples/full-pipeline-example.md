# Transcript Processor Example

## Full Pipeline: Discovery Call with Acme Corp

### Phase 1: Poll — Fireflies Returns New Transcript

```json
{
  "data": {
    "transcripts": [
      {
        "id": "ASxwZxCstx",
        "title": "Discovery Call — Acme Corp",
        "date": "2026-04-08",
        "duration": 2700,
        "organizer_email": "jane.smith@company.com",
        "meeting_attendees": [
          { "displayName": "Jane Smith", "email": "jane.smith@company.com" },
          { "displayName": "John Davis", "email": "jdavis@acme.com" },
          { "displayName": "Lisa Park", "email": "lpark@acme.com" }
        ],
        "summary": {
          "overview": "Discovery call discussing Acme Corp's need to modernize their operations platform. John Davis outlined a $200K budget for Q3 implementation. Main concerns around integration with legacy SAP system.",
          "action_items": [
            "Schedule technical demo for April 15",
            "Send integration architecture overview",
            "Connect Lisa with our solutions engineer"
          ],
          "keywords": ["integration", "SAP", "Q3", "budget", "modernization", "platform"],
          "topics_discussed": ["Budget and timeline", "Integration requirements", "Technical demo planning", "Stakeholder alignment"]
        },
        "sentences": [
          { "speaker_name": "John Davis", "text": "We've allocated about two hundred thousand for this initiative in Q3.", "start_time": 342, "end_time": 348 },
          { "speaker_name": "Jane Smith", "text": "That's helpful. And who else needs to sign off on this?", "start_time": 349, "end_time": 352 },
          { "speaker_name": "John Davis", "text": "Ultimately our CIO, Raj Patel, makes the final call. But Lisa and I can champion it.", "start_time": 353, "end_time": 360 },
          { "speaker_name": "Lisa Park", "text": "Our biggest concern is the SAP integration. We've had bad experiences with vendors promising easy integrations.", "start_time": 420, "end_time": 430 },
          { "speaker_name": "John Davis", "text": "Yeah, if we could see a technical demo focused on the SAP piece, that would move things forward.", "start_time": 431, "end_time": 438 },
          { "speaker_name": "Jane Smith", "text": "Absolutely. Let me set up a demo for next week — how's April 15th?", "start_time": 439, "end_time": 443 }
        ]
      }
    ]
  }
}
```

**Ledger check:** `ASxwZxCstx` not in ledger → queue for processing.

### Phase 2: Extract — SFDC Matching + Claude Extraction

**Attendee match results:**

```json
{
  "jdavis@acme.com": {
    "contact_id": "003xx000004TmE1",
    "contact_name": "John Davis",
    "account_id": "001xx000003Rw2b",
    "account_name": "Acme Corp",
    "opportunities": [
      {
        "id": "006xx000005PqR2",
        "name": "Acme Platform Upgrade",
        "stage": "Qualification",
        "amount": 200000
      }
    ]
  },
  "lpark@acme.com": {
    "contact_id": "003xx000004TmE2",
    "contact_name": "Lisa Park",
    "account_id": "001xx000003Rw2b",
    "account_name": "Acme Corp"
  }
}
```

**Claude extraction result:**

```json
{
  "fields": {
    "Subject": "Discovery Call — Acme Corp",
    "StartDateTime": "2026-04-08T14:00:00.000+0000",
    "EndDateTime": "2026-04-08T14:45:00.000+0000",
    "OwnerId": "005xx000001Sv1a",
    "WhoId": "003xx000004TmE1",
    "WhatId": "006xx000005PqR2",
    "Description": "Discovery call covering budget, integration requirements, and next steps. Acme allocated $200K for Q3. Primary concern is SAP integration. CIO Raj Patel is final decision maker.",
    "Deal_Stage__c": "Qualification",
    "Budget__c": 200000,
    "Decision_Maker__c": "Raj Patel (CIO)",
    "Champion__c": "John Davis, Lisa Park",
    "Next_Steps__c": "Technical demo focused on SAP integration — April 15",
    "Competitor__c": null,
    "Pain_Points__c": "Legacy SAP integration concerns; bad prior vendor experiences",
    "Timeline__c": "Q3 2026",
    "Meeting_Type__c": "Discovery",
    "Attendee_Count__c": 3,
    "Follow_Up_Date__c": "2026-04-15",
    "Objections__c": "Integration reliability based on past vendor failures",
    "Product_Interest__c": "Operations Platform",
    "Buying_Process__c": "Champion-led, CIO final approval",
    "Meeting_Outcome__c": "Positive — demo scheduled",
    "Key_Quote__c": "If we could see a technical demo focused on the SAP piece, that would move things forward",
    "Engagement_Score__c": "High",
    "Risk_Factors__c": "Prior bad vendor experience may cause hesitancy",
    "Action_Items__c": "1. Schedule demo Apr 15\n2. Send integration architecture doc\n3. Connect Lisa with solutions engineer"
  },
  "confidence": {
    "Subject": 0.98,
    "StartDateTime": 0.99,
    "EndDateTime": 0.95,
    "Budget__c": 0.92,
    "Decision_Maker__c": 0.88,
    "Champion__c": 0.85,
    "Next_Steps__c": 0.95,
    "Competitor__c": 0.70,
    "Pain_Points__c": 0.90,
    "Timeline__c": 0.82,
    "Deal_Stage__c": 0.75,
    "Meeting_Type__c": 0.93,
    "Objections__c": 0.80,
    "Product_Interest__c": 0.78,
    "Buying_Process__c": 0.72,
    "Meeting_Outcome__c": 0.88,
    "Engagement_Score__c": 0.70,
    "Risk_Factors__c": 0.75
  },
  "notes": "Competitor field null — no competitors were mentioned. Budget confidence high as John stated explicit dollar amount. Deal stage kept at Qualification since no proposal was presented yet."
}
```

### Phase 3: Approval Email Sent

```
To: jane.smith@company.com
Subject: ✅ Meeting logged — Review & approve: Discovery Call — Acme Corp

Hi Jane,

I've processed your meeting transcript and extracted the following
for your SFDC Event record. Please review:

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Meeting:  Discovery Call — Acme Corp
Date:     April 8, 2026, 2:00 PM – 2:45 PM
Duration: 45 minutes
Contact:  John Davis (VP Operations)
Account:  Acme Corp
Opportunity: Acme Platform Upgrade

━━━ Extracted Fields ━━━━━━━━━━━━━━━

 1. Subject:          Discovery Call — Acme Corp
 2. Deal Stage:       Qualification
 3. Budget:           $200,000
 4. Decision Maker:   Raj Patel (CIO)
 5. Champion:         John Davis, Lisa Park
 6. Next Steps:       Technical demo focused on SAP integration — April 15
 7. Competitor:       None mentioned
 8. Pain Points:      Legacy SAP integration concerns; bad prior vendor experiences
 9. Timeline:         Q3 2026
10. Meeting Type:     Discovery
11. Attendees:        3
12. Follow-Up Date:   April 15, 2026
13. Objections:       Integration reliability based on past vendor failures
14. Product Interest: Operations Platform
15. Buying Process:   Champion-led, CIO final approval
16. Meeting Outcome:  Positive — demo scheduled
17. Engagement Score: High
18. Risk Factors:     Prior bad vendor experience may cause hesitancy
19. Action Items:     1. Schedule demo Apr 15
                      2. Send integration architecture doc
                      3. Connect Lisa with solutions engineer

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

→ Reply "approved" to log as-is
→ Reply with corrections (e.g., "budget is 150k, timeline is Q2 not Q3")
→ No reply needed — auto-logs in 4 hours

— AUTX
```

### Phase 4: Rep Replies with Corrections

**Rep reply:**

```
Looks mostly good but timeline should be Q2 not Q3 — they want 
to start sooner. Also Lisa is more of an influencer, not a champion. 
John is the sole champion. Approved with those changes.
```

**Claude parse result:**

```json
{
  "Timeline__c": "Q2 2026",
  "Champion__c": "John Davis",
  "Buying_Process__c": "Champion-led (John Davis), Influencer (Lisa Park), CIO final approval"
}
```

### Phase 5: Logged to SFDC

**SFDC POST response:**

```json
{
  "id": "00Uxx000001xyz",
  "success": true
}
```

**Ledger entry:**

```json
{
  "fireflies_transcript_id": "ASxwZxCstx",
  "rep_id": "rep-001",
  "sfdc_event_id": "00Uxx000001xyz",
  "processed_at": "2026-04-08T15:30:00Z",
  "status": "logged",
  "approval_status": "approved_with_corrections",
  "extraction_confidence": 0.84,
  "corrections_applied": ["Timeline__c", "Champion__c", "Buying_Process__c"]
}
```

**Confirmation email sent:**

```
To: jane.smith@company.com
Subject: ✅ Logged: Discovery Call — Acme Corp

Your meeting has been logged to Salesforce with your corrections applied.

View in SFDC: https://yourorg.lightning.force.com/lightning/r/Event/00Uxx000001xyz/view

— AUTX
```
