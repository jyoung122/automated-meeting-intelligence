# Compass Integration

How to wire up DSIP to Diamanti's CRM ("Compass") for open item sync and demo event logging.

---

## Current Status

The Compass integration is a documented stub in `skills/compass-client/`. The function signatures, return shapes, and error handling patterns are all defined. The actual API calls need to be filled in once we know what platform Compass is running on.

DSIP runs fully without Compass — meetings are ingested, extracted, tracked, and digested entirely from local JSON state. Compass sync is additive: it writes open items and demo events back to the CRM so pod leads can see them there too.

---

## What We Need from Jared

Jared needs to answer these questions. Once he has the answers, Claude Code can implement the integration in a single session.

### The Non-Negotiables (P0)

**1. What platform is Compass?**

The most important question. Options:
- **Salesforce** — Already have a full `sfdc-client` skill in this repo. Implementation is 80% done.
- **HubSpot** — Well-documented REST API. Implementation is straightforward.
- **Custom platform** — Need API docs or a Postman collection from Jared's IT team.

> How to find out: Ask your manager or the system admin who manages Compass. Look at the URL when you're logged into Compass — if it ends in `salesforce.com`, `lightning.force.com`, or `my.salesforce.com`, it's Salesforce. If it ends in `hubspot.com` or similar, it's HubSpot.

**2. API endpoint and auth method**

For any platform, we need:
- The base API URL (e.g., `https://your-org.salesforce.com/services/data/v58.0/`)
- How to authenticate: OAuth 2.0 (most enterprise tools), API key (simpler), or Bearer token

> How to find out: Ask your IT/admin team. For Salesforce: it's the Connected Apps section in Setup. For HubSpot: it's Settings → Integrations → Private Apps.

**3. Object model**

We need to know what object/field stores each of these things in Compass:

| DSIP Data | What It Maps To in Compass |
|-----------|---------------------------|
| "Demo completed" event | ??? — an Activity? A custom field on Account? A custom object? |
| Open item (action item from meeting) | ??? — a Task? A custom object? |
| Account last-touch date | ??? — a field on Account? Auto-calculated? |
| Contact record | Standard Contact object? |

> How to find out: Go into Compass and look at an existing demo event or open item. What type of record is it? What fields does it have? Screenshot and send to Jared's dad.

---

### Once Jared Has the Info

**If Compass is Salesforce:**

The `sfdc-client` skill in this repo is almost fully usable. Map the DSIP operations to Salesforce objects:

| DSIP Operation | Salesforce Object |
|----------------|------------------|
| `logDemoEvent` | Create `Event` or `Task` record with `Subject = "Fusion X Demo"` and link to `Account` |
| `createOpenItem` | Create `Task` with `WhatId = Account.Id`, `Subject = description`, `ActivityDate = dueDate` |
| `updateAccountLastTouch` | PATCH `Account.Last_Activity_Date__c` (if field exists) or log an `Activity` |
| `getAccounts` | SOQL: `SELECT Id, Name, LastActivityDate FROM Account WHERE ...` |

**If Compass is HubSpot:**

Use HubSpot REST API v3:
- Deals → pipeline stage tracking
- Contacts → attendee matching
- Engagements → activity logging (calls, meetings, demos)
- Tasks → open items

**If Compass is something custom:**

Jared should get a Postman collection or API reference from IT. The `compass-client.js` stub is structured so that each function just needs a `fetch()` call added.

---

## Implementing the Stub

Once Jared provides the info, the implementation is one file: `skills/compass-client/scripts/compass-client.js`.

Each function is already declared with the right signature and return shape. The TODO comments explain exactly what API call to make. For example:

```javascript
export async function createOpenItem({ apiKey, description, owner, dueDate, accountId }) {
  // TODO: Replace this with the actual API call once platform is confirmed.
  // For Salesforce:
  //   POST {instance_url}/services/data/v58.0/sobjects/Task/
  //   Body: { Subject: description, OwnerId: ownerSFDCId, ActivityDate: dueDate, WhatId: accountId }
  //   Auth: Authorization: Bearer {access_token}
  console.warn('[WARN] [compass-client] Not yet implemented');
  return { item_id: null, success: false };
}
```

With the platform confirmed, replace the TODO block with real `fetch()` calls following the same pattern as `fireflies-client` (POST with Bearer auth, retry logic, error handling).

---

## Testing the Integration

Once implemented, test in this order:

1. **Auth test:** Call `getAccounts` with `{ apiKey, lastTouchSince: "2026-01-01" }` — should return an array of accounts.

2. **Write test (dry run):** Call `createOpenItem` with a test account ID — verify the record appears in Compass. Then delete it.

3. **Full pipeline test:** Run `npm run dsip:ingest` → trigger extraction → run `npm run dsip:track` → check that open items and demo events appear in Compass.

4. **Error case:** Pass an invalid API key — should log `authentication_error` and not crash the pipeline.

---

## What If We Never Get Compass Access?

DSIP delivers full value without Compass:
- Monday digests go to pod leads via email
- Demo counts and open items are tracked in `dsip-ledger.json`
- Recommendations are generated from local state

The only thing Compass sync adds is visibility in the CRM tool. If that's not available yet, skip it entirely and focus on getting the digest emails working first.
