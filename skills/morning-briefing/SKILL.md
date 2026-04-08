# AUTX-2: Morning Briefing

## Purpose

Sends each rep a personalized email at 6 AM with their meetings for the day, pulled from SFDC. Provides context on contacts, accounts, and opportunities so reps walk into meetings prepared.

## Trigger

Claude Code Schedule — daily at 6:00 AM, Monday–Friday.

## Dependencies

- `skills/sfdc-client` — query Events, Contacts, Accounts, Opportunities
- `skills/outlook-email` — send briefing emails

## Inputs

| Input | Source |
|-------|--------|
| Active rep list | `config/config.json` |
| Today's Events per rep | SFDC REST API (SOQL query) |
| Related Account/Contact/Opportunity data | SFDC REST API |

## Workflow

1. Load active reps from `config/config.json`
2. Refresh SFDC auth token if needed (`sfdc-client/scripts/refresh-token.js`)
3. For each active rep:
   a. Query SFDC for today's Events owned by the rep
   b. For each Event, pull related:
      - Contact name, title, email (`WhoId`)
      - Account name (`WhatId` or via Contact's AccountId)
      - Opportunity name, stage, amount (if linked)
      - Prior meeting notes (last Event with same Contact, if any)
   c. Compile into briefing format using `templates/morning-briefing.md`
   d. Send via `outlook-email/scripts/send-email.js`
4. Log completion with count of briefings sent

## SFDC Queries

### Today's Events

```sql
SELECT Id, Subject, StartDateTime, EndDateTime, Description,
       Location, Type,
       Who.Id, Who.Name, Who.Email, Who.Title,
       What.Id, What.Name, What.Type
FROM Event
WHERE OwnerId = '{sfdc_user_id}'
  AND StartDateTime >= {today_start_utc}
  AND StartDateTime <= {today_end_utc}
ORDER BY StartDateTime ASC
```

### Related Opportunity (if WhatId is an Opportunity)

```sql
SELECT Id, Name, StageName, Amount, CloseDate, NextStep
FROM Opportunity
WHERE Id = '{what_id}'
```

### Prior Meeting with Same Contact

```sql
SELECT Subject, StartDateTime, Description
FROM Event
WHERE WhoId = '{who_id}'
  AND OwnerId = '{sfdc_user_id}'
  AND StartDateTime < {today_start_utc}
ORDER BY StartDateTime DESC
LIMIT 1
```

## Email Format

See `templates/morning-briefing.md` for the full template.

Key sections per meeting:
- Time and subject
- Contact name, title, email
- Account name
- Linked opportunity (stage, amount)
- Prior meeting context (if available)
- Event description/notes

## Output

- One email per rep with meetings (skip reps with no meetings today)
- Log entry: `{date}-morning-briefing.log`

## Error Handling

| Error | Action |
|-------|--------|
| SFDC query fails for one rep | Log error, continue to next rep |
| Rep has no meetings today | Skip — do not send empty briefing |
| SFDC auth expired and refresh fails | Halt all, alert operator |
| Outlook send fails | Log error, continue to next rep |

## Edge Cases

- **All-day events:** Include but note as "All Day" instead of time range
- **Internal-only meetings:** Include — rep may still want the reminder
- **Recurring events:** Show each occurrence individually
- **No description:** Show meeting with note "No agenda provided"
