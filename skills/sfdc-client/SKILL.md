# SFDC Client

## Purpose

Shared skill providing all Salesforce REST API interactions. Handles OAuth token management, SOQL queries, Event CRUD, schema caching, and Contact/Account matching.

## API Details

- **Base URL:** `https://{instance}.salesforce.com/services/data/v66.0/`
- **Auth:** OAuth 2.0 (single integration user)
- **Format:** JSON

## Auth Configuration

Stored in `config/sfdc_auth.json`:

```json
{
  "instance_url": "https://yourorg.my.salesforce.com",
  "client_id": "3MVG9...",
  "client_secret": "...",
  "refresh_token": "...",
  "access_token": "current_token_here",
  "token_expires_at": "2026-04-08T20:00:00Z"
}
```

### Token Refresh Flow

1. Check if `access_token` is expired (compare `token_expires_at` to now)
2. If expired, POST to `/services/oauth2/token` with refresh_token grant
3. Update `access_token` and `token_expires_at` in config
4. If refresh fails, alert operator (refresh tokens can be revoked by admin)

## Available Operations

### 1. Refresh Token — `scripts/refresh-token.js`

Refreshes the OAuth access token using the stored refresh token.

### 2. Refresh Schema — `scripts/refresh-schema.js`

Calls `GET /sobjects/Event/describe/` and caches the field schema. Run daily at 5 AM via maintenance schedule.

### 3. SOQL Query — `scripts/query.js`

Executes arbitrary SOQL queries. Used by AUTX-2, AUTX-3, and AUTX-4.

```
GET /services/data/v66.0/query/?q={soql_encoded}
```

Handles pagination via `nextRecordsUrl` for large result sets.

### 4. Lookup User — `scripts/lookup-user.js`

Finds SFDC User ID by email address.

```sql
SELECT Id, Name, Email, IsActive FROM User WHERE Email = '{email}'
```

### 5. Match Attendees — `scripts/match-attendees.js`

Given a list of email addresses (from Fireflies attendees), returns matched SFDC Contacts, their Accounts, and linked Opportunities.

```sql
SELECT Id, Name, Email, Title, Account.Id, Account.Name
FROM Contact
WHERE Email IN ('{email1}', '{email2}')
```

Then for each matched Contact's Account:

```sql
SELECT Id, Name, StageName, Amount, CloseDate
FROM Opportunity
WHERE AccountId = '{account_id}'
  AND IsClosed = false
ORDER BY Amount DESC
LIMIT 5
```

### 6. Create Event — `scripts/create-event.js`

Creates a new Event record.

```
POST /services/data/v66.0/sobjects/Event/
Content-Type: application/json

{field_payload}
```

### 7. Update Event — `scripts/update-event.js`

Updates an existing Event record.

```
PATCH /services/data/v66.0/sobjects/Event/{event_id}
Content-Type: application/json

{field_payload}
```

## Error Handling

| HTTP Status | Meaning | Action |
|------------|---------|--------|
| 401 | Token expired | Refresh token, retry once |
| 400 | Validation error | Parse error fields, retry without failing fields |
| 403 | Insufficient permissions | Alert operator — integration user needs more perms |
| 429 | Rate limit | Back off, retry after `Retry-After` header |
| 500 | SFDC server error | Retry with exponential backoff (max 3) |

## Notes

- Always use DML-safe field API names (e.g., `Deal_Stage__c` not "Deal Stage")
- The integration user's OwnerId is NOT the rep's OwnerId — always set `OwnerId` explicitly
- SOQL datetime literals: use `TODAY`, `YESTERDAY`, or ISO format with timezone
- Schema cache TTL: 24 hours (fields rarely change, but CEO might add #26)
