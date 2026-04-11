# Compass Client

## Purpose

Shared skill providing all CRM interactions for the DSIP pipeline. Used by DSIP Phase 3 (Sync) to write open items, update account last-touch dates, and log demo events.

## Status: Stub — Pending Jared's API Details

This skill is a stub in v1. The functions are defined and the integration points are documented, but the actual API calls need to be implemented once Jared provides the following information.

## P0 Config Items Needed from Jared

| Item | Why It's Needed |
|------|----------------|
| **Platform identity** | Is "Compass" Salesforce, HubSpot, a custom platform, or a third-party tool? Determines which API client to write. |
| **API endpoint** | The base URL for REST or GraphQL calls |
| **Auth method** | OAuth 2.0 (with client credentials or user flow)? API key? Bearer token? |
| **Object model** | What objects represent: accounts, contacts, open items, demo events? What are the field names? |
| **Open item schema** | What fields does an "open item" have? (title, owner, due date, linked account?) |
| **Demo event schema** | How are completed demos recorded? (Custom object? Activity log? Field on Account?) |

Once Jared provides these, fill in the `compass-client.js` script. The function signatures and return shapes are already defined — only the API calls need implementing.

## Available Operations

All functions are exported from `scripts/compass-client.js`.

### `getAccounts({ apiKey, lastTouchSince })`

Returns a list of accounts with their last activity dates.

**Returns:**
```json
[
  {
    "account_id": "string",
    "account_name": "string",
    "last_touch_date": "ISO datetime",
    "primary_contact": "string",
    "pipeline_stage": "string"
  }
]
```

### `updateAccountLastTouch({ apiKey, accountId, touchDate, meetingTitle })`

Updates the last_touch_date on an account record after a pod member met with them.

**Returns:** `{ success: true }` or throws.

### `createOpenItem({ apiKey, description, owner, dueDate, accountId, linkedMeetingTitle })`

Creates a new open item (task/activity) in Compass linked to an account.

**Returns:**
```json
{ "item_id": "string", "success": true }
```

### `logDemoEvent({ apiKey, accountId, contactId, demoDate, repName, notes })`

Records a completed Fusion X demo event against an account.

**Returns:** `{ success: true }` or throws.

### `getOpenItems({ apiKey, podMembers, status })`

Returns open items assigned to any pod member, optionally filtered by status.

**Returns:**
```json
[
  {
    "item_id": "string",
    "description": "string",
    "owner": "string",
    "due_date": "ISO date or null",
    "status": "open | completed | overdue",
    "account_name": "string"
  }
]
```

## Implementation Notes

When Jared's API details arrive:

1. If Compass is **Salesforce**: adapt `sfdc-client` skill patterns (already documented in this repo). Use SOQL for reads, sObject endpoints for writes. Map `createOpenItem` to `Task` object creation with `WhatId` linked to Account.

2. If Compass is **HubSpot**: use HubSpot REST API v3. Engagements endpoint for activities, Deals for pipeline tracking.

3. If Compass is a **custom platform**: ask Jared for the API docs / Postman collection. Build a thin fetch-based client matching the patterns in `fireflies-client`.

## Error Handling

All functions should follow the same patterns as `fireflies-client`:
- Retry up to 3 times with exponential backoff on 429 and 5xx errors
- Throw `authentication_error` on 401/403 — caller should mark the key invalid
- Log all errors with `[ERROR] [compass-client]` prefix
- DSIP sync is non-blocking — a Compass failure should not block extraction or digest delivery

## Notes

- If Compass turns out to be Salesforce, the `sfdc-client` skill (already in this repo) can be used directly — no new code needed beyond config mapping
- Compass sync enriches the pipeline but is not required for DSIP to deliver value — recommendations and digests run entirely from the local JSON ledger
