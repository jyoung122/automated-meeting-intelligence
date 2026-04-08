# Onboarding Example

## Example: Onboarding Jane Smith

### Input

```
Name:  Jane Smith
Email: jane.smith@company.com
Fireflies API key: ff-live-abc123def456
```

### Fireflies Validation Response

```json
{
  "data": {
    "user": {
      "user_id": "usr_abc123",
      "email": "jane.smith@company.com",
      "name": "Jane Smith",
      "num_transcripts": 47,
      "recent_meeting": "2026-04-07T16:00:00Z"
    }
  }
}
```

### SFDC User Lookup Response

```json
{
  "totalSize": 1,
  "records": [
    {
      "Id": "005xx000001Sv1a",
      "Name": "Jane Smith",
      "Email": "jane.smith@company.com",
      "IsActive": true
    }
  ]
}
```

### Resulting Config Entry

```json
{
  "rep_id": "rep-001",
  "name": "Jane Smith",
  "email": "jane.smith@company.com",
  "sfdc_user_id": "005xx000001Sv1a",
  "sfdc_owner_id": "005xx000001Sv1a",
  "fireflies_api_key": "encrypted::base64encodedstring==",
  "onboarded_at": "2026-04-08T14:00:00Z",
  "active": true
}
```

### Welcome Email Sent

```
To: jane.smith@company.com
Subject: Welcome to AUTX — Your meetings are now auto-logged

Hi Jane,

You're all set! Here's what happens now:

• Every morning at 6 AM, you'll get a briefing of your day's meetings
• After each call, Fireflies captures the transcript automatically
• AUTX extracts the key details and logs them to Salesforce for you
• You'll get an email to review — just reply "approved" or note any corrections
• At 6 PM, the whole team gets a daily activity digest

No more manual SFDC data entry. Just focus on selling.

Questions? Reply to this email.

— AUTX (Oak Ridge Automation)
```
