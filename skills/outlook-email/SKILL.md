# Outlook Email

## Purpose

Shared skill providing email send and read operations via local Outlook. Used by all AUTX modules for sending briefings, approval requests, digests, and reading rep replies.

## Interface

All operations use the local Outlook application. No SMTP server, no third-party email service, no MS Graph API. This avoids IT dependencies and works with whatever Outlook account is configured on the machine running Claude Code.

## Available Operations

### 1. Send Email — `scripts/send-email.js`

Sends an email via local Outlook.

**Parameters:**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `to` | string or string[] | Yes | Recipient email(s) |
| `cc` | string or string[] | No | CC recipients |
| `subject` | string | Yes | Email subject line |
| `body` | string | Yes | Email body (plain text or HTML) |
| `isHtml` | boolean | No | If true, body is rendered as HTML (default: false) |
| `importance` | string | No | "low", "normal", "high" (default: "normal") |

**Usage patterns by module:**

| Module | Format | Recipients |
|--------|--------|------------|
| AUTX-1 Welcome | Plain text | Single rep |
| AUTX-2 Morning Briefing | Plain text | Single rep per email |
| AUTX-3 Approval Request | Plain text | Single rep |
| AUTX-3 Confirmation | Plain text | Single rep |
| AUTX-4 Evening Digest | HTML | All reps + leadership |

### 2. Read Replies — `scripts/read-replies.js`

Checks the Outlook inbox for replies matching specific criteria.

**Parameters:**

| Param | Type | Required | Description |
|-------|------|----------|-------------|
| `subjectFilter` | string | Yes | Substring to match in subject line |
| `fromFilter` | string | No | Filter by sender email |
| `since` | string (ISO datetime) | Yes | Only return emails received after this time |
| `unreadOnly` | boolean | No | Only return unread emails (default: true) |
| `markAsRead` | boolean | No | Mark matched emails as read after retrieval (default: true) |

**Returns:**

```json
[
  {
    "from": "jane.smith@company.com",
    "subject": "Re: Meeting logged — Review & approve: Discovery Call — Acme Corp",
    "body": "Approved with changes — timeline is Q2 not Q3.",
    "receivedAt": "2026-04-08T16:15:00Z",
    "isRead": false
  }
]
```

**Matching logic for AUTX-3:**

The approval emails use a consistent subject pattern:
```
✅ Meeting logged — Review & approve: {meeting_title}
```

Replies will have:
```
Re: ✅ Meeting logged — Review & approve: {meeting_title}
```

Match on the meeting title substring to correlate replies to specific transcripts in the ledger.

### 3. Send HTML Email — `scripts/send-html-email.js`

Convenience wrapper for sending HTML emails (used by AUTX-4 digest).

**Parameters:**

Same as send-email but `isHtml` is always true. Accepts a file path to an HTML template or inline HTML string.

## Email Best Practices

### Plain Text Emails (AUTX-1, 2, 3)

- Use box-drawing characters (━, │, ┌, └) for visual structure
- Keep line width under 72 characters for readability
- Use consistent spacing and indentation
- Include clear call-to-action at the bottom

### HTML Emails (AUTX-4)

- Max width: 600px
- Inline CSS only (no `<style>` blocks — many clients strip them)
- Use HTML tables for layout (not flexbox/grid)
- Web-safe fonts: Arial, Helvetica, sans-serif
- Include plain-text fallback
- Oak Ridge brand colors:
  - Primary green: `#34a85a`
  - Dark text: `#333333`
  - Light background: `#f9f9fa`
  - Accent blue: `#6495ed`
  - White: `#ffffff`

### Subject Line Conventions

| Module | Pattern | Example |
|--------|---------|---------|
| AUTX-1 | Welcome to AUTX — ... | Welcome to AUTX — Your meetings are now auto-logged |
| AUTX-2 | ☀️ Your meetings today — {date} | ☀️ Your meetings today — Tuesday, April 8 |
| AUTX-3 (approval) | ✅ Meeting logged — Review & approve: {title} | ✅ Meeting logged — Review & approve: Discovery Call — Acme Corp |
| AUTX-3 (confirm) | ✅ Logged: {title} | ✅ Logged: Discovery Call — Acme Corp |
| AUTX-4 | 📊 Daily Sales Digest — {date} | 📊 Daily Sales Digest — Tuesday, April 8, 2026 |

## Error Handling

| Error | Action |
|-------|--------|
| Outlook not running | Attempt to start, retry once; if fails, queue email |
| Send fails | Log error, add to retry queue for next schedule run |
| Read fails | Log warning, treat as "no replies" — will check again next run |
| No matching replies | Normal — return empty array |

## Notes

- Local Outlook means emails come from whatever account is signed in — ensure this is a service or team account, not a personal account
- Read-replies marks emails as read to avoid re-processing — if the schedule crashes mid-run, some replies may be missed until the next retry window
- HTML emails should be tested in Outlook desktop, Outlook web, Gmail, and Apple Mail before going live
