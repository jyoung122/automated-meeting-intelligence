# Outlook Email Examples

## Sending a plain text email (AUTX-2 briefing)

```javascript
sendEmail({
  to: "jane.smith@company.com",
  subject: "☀️ Your meetings today — Tuesday, April 8",
  body: "Hi Jane,\n\nHere's your schedule for today:\n\n...",
  isHtml: false
});
```

## Sending an HTML email (AUTX-4 digest)

```javascript
sendEmail({
  to: ["jane@co.com", "tom@co.com", "mike@co.com", "sarah@co.com"],
  cc: ["ceo@company.com"],
  subject: "📊 Daily Sales Digest — Tuesday, April 8, 2026",
  body: htmlContent,
  isHtml: true
});
```

## Reading replies (AUTX-3 approval check)

```javascript
const replies = readReplies({
  subjectFilter: "Review & approve",
  since: "2026-04-08T12:00:00Z",
  unreadOnly: true,
  markAsRead: true
});

// Returns:
[
  {
    "from": "jane.smith@company.com",
    "subject": "Re: Meeting logged — Review & approve: Discovery Call — Acme Corp",
    "body": "Approved with changes — timeline is Q2 not Q3.",
    "receivedAt": "2026-04-08T16:15:00Z"
  }
]
```
