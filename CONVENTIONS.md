# AUTX Conventions

## Coding Standards

### Language & Runtime

- **Node.js** for all scripts (>=18.x for native fetch support)
- **ES Modules** (`import/export`) — all files use `.js` extension with `"type": "module"` in package.json
- **No TypeScript** for v1 — keep the iteration speed high; add types in v2 if the project stabilizes
- **No frameworks** — raw Node.js with minimal dependencies. Each script should be runnable standalone.

### File Naming

- Scripts: `kebab-case.js` (e.g., `refresh-token.js`, `match-attendees.js`)
- Config files: `kebab-case.json` (e.g., `schema-cache.json`)
- Skill docs: Always `SKILL.md` (uppercase)
- Examples: descriptive `kebab-case` with appropriate extension

### Script Structure

Every script should follow this pattern:

```javascript
/**
 * script-name.js
 * 
 * One-line description of what this script does.
 * 
 * Usage:
 *   node scripts/script-name.js --param value
 * 
 * Dependencies:
 *   - list config files read
 *   - list other scripts called
 */

import { readFileSync } from 'fs';

// --- Config ---
const CONFIG_PATH = process.env.AUTX_CONFIG || '~/.autx/config/config.json';

// --- Main ---
async function main() {
  // Implementation
}

// --- Helpers ---
// (keep helpers in the same file unless reused across multiple scripts)

// --- Execute ---
main().catch(err => {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
});
```

### Error Handling

- **Always use try/catch** around API calls
- **Log errors with context:** `[ERROR] [AUTX-3] [rep-001] SFDC write failed: 400 Bad Request — field Budget__c invalid`
- **Never swallow errors silently** — at minimum, log to stderr
- **Per-rep isolation:** One rep's failure must not block other reps. Use a loop with individual try/catch per rep.
- **Retry pattern:** Max 3 retries with exponential backoff (1s, 2s, 4s) for transient errors (429, 500, network timeout)

### Logging

Format: `[LEVEL] [MODULE] [CONTEXT] Message`

```
[INFO]  [AUTX-3] [rep-001] Processing transcript ASxwZxCstx
[WARN]  [AUTX-3] [rep-001] Low confidence (0.42) on field Deal_Stage__c
[ERROR] [AUTX-3] [rep-001] SFDC write failed: 400 — INVALID_FIELD_VALUE
[INFO]  [AUTX-3] Summary: 3 reps processed, 5 transcripts logged, 1 error
```

Levels:
- `INFO` — Normal operations, milestones
- `WARN` — Non-fatal issues (low confidence, missing optional data)
- `ERROR` — Failures requiring attention
- `DEBUG` — Verbose output for troubleshooting (only when `--verbose` flag is passed)

### Comments

- **Every function** gets a one-line JSDoc comment explaining what it does
- **Complex logic** gets inline comments explaining "why" — not "what"
- **API calls** get a comment referencing the relevant SKILL.md section
- **Don't comment obvious code** — `// increment counter` above `count++` is noise

---

## Architectural Decisions

### Why skills instead of a monolith?

Each skill is independently testable, documentable, and replaceable. A junior dev can understand `fireflies-client` without understanding the full pipeline. Claude Code can read one `SKILL.md` and implement that skill without needing the entire project context.

### Why JSON config files instead of a database?

AUTX manages a small number of reps (likely <10). JSON files are human-readable, easy to debug, and require zero infrastructure. If scale demands it, migrate to SQLite — the config interface is abstracted enough that swapping storage is a one-file change per config.

### Why per-rep Fireflies keys instead of admin API?

The Fireflies API scopes access by API key owner. There's no admin endpoint to pull all users' transcripts. Per-rep keys are the only option. The tradeoff is managed through AUTX-1 onboarding which makes setup quick.

### Why a single SFDC integration user?

Per-rep SFDC OAuth would require managing refresh tokens for every rep, handling re-auth flows when tokens expire, and building a consent UI. A single integration user with `OwnerId` set per-record achieves the same result with one token to manage.

### Why local Outlook instead of SendGrid/SMTP?

Avoids third-party email service setup, keeps data on-premises, and works with whatever Outlook account is already configured. Tradeoff: tied to the machine running Claude Code. Acceptable for v1.

### Why email-based approvals instead of a web UI?

Reps live in their inbox. A web UI adds a context switch they won't make. Email reply parsing is imperfect but good enough — Claude handles the natural language interpretation. Day 2 adds Outlook Adaptive Cards for a cleaner UX.

### Why auto-approve after timeout?

The goal is 100% SFDC coverage. If we gate on rep approval, non-responsive reps create gaps — which is the original problem. Auto-approve with notification gives reps the chance to correct but doesn't let inaction block data flow.

### Why dynamic schema from Event/describe?

The CEO adds fields. If the extraction prompt is hardcoded to 25 fields, adding #26 requires a code change. By reading the schema dynamically, the system adapts automatically. The prompt rebuilds itself every time the schema cache refreshes.

### Why confidence scores on extraction?

Not all fields are equally extractable from every transcript. Confidence scores let us:
- Flag uncertain fields in the approval email (⚠️)
- Track extraction quality over time
- Identify fields that consistently score low (candidate for removal or prompt tuning)
- Set thresholds for auto-approve vs. force-review

---

## API Interaction Patterns

### Fireflies (GraphQL)

- Always POST to `https://api.fireflies.ai/graphql`
- Auth: `Authorization: Bearer {api_key}` header
- Request only the fields you need — GraphQL lets you be selective
- Date filtering is client-side (API returns reverse chronological, use `limit` to bound)

### Salesforce (REST)

- Base URL: `{instance_url}/services/data/{api_version}/`
- Auth: `Authorization: Bearer {access_token}` header
- Always check token expiry before making calls — refresh proactively
- Use SOQL for reads, sObject endpoints for writes
- Handle `nextRecordsUrl` for paginated query results
- Field API names are case-sensitive for custom fields (`Deal_Stage__c` not `deal_stage__c`)

### Claude (Field Extraction)

- Use Claude Code's built-in Claude access — no separate API key needed
- Always include the full SFDC schema in the system prompt for extraction
- Always request JSON-only output with explicit schema
- Strip markdown fences from responses before parsing
- Validate all extracted values against the schema before accepting

### Outlook (Local)

- Send and read operations use the local Outlook application
- Subject line patterns are critical for reply matching — keep them consistent
- Mark processed replies as read to avoid re-processing
- HTML emails use inline CSS only — no external stylesheets

---

## Testing

### Manual Testing Checklist

Before any module goes live:

- [ ] Run with `--dry-run` flag (no SFDC writes, no emails sent)
- [ ] Test with a single rep (`--rep rep-001`)
- [ ] Verify Fireflies API key validation works with a real key
- [ ] Verify SFDC token refresh works
- [ ] Verify SFDC Event creation with all 25 fields
- [ ] Test extraction with a real Fireflies transcript
- [ ] Test reply parsing with various correction formats
- [ ] Test with an empty transcript (should skip gracefully)
- [ ] Test with an internal-only meeting (should skip if configured)
- [ ] Verify ledger deduplication (same transcript doesn't process twice)

### Example-Driven Development

Every skill has an `examples/` folder with sample inputs and outputs. When implementing a script:

1. Read the example to understand the expected shape
2. Hardcode the example data as a test fixture
3. Implement against the fixture
4. Swap in real API calls
5. Verify output matches the example shape

---

## Git Workflow

- `main` — stable, tested code only
- `dev` — active development
- Feature branches: `feature/{skill-name}-{description}` (e.g., `feature/sfdc-client-token-refresh`)
- Commit messages: `[AUTX-N] description` or `[skill-name] description`
  - `[AUTX-3] Add retry logic for SFDC write failures`
  - `[sfdc-client] Implement token refresh flow`
  - `[config] Add new field to rep config schema`

---

## Glossary

| Term | Meaning |
|------|---------|
| AUTX | Automation Transactions — the name of this system |
| AUTX-1 through AUTX-4 | The four pipeline modules (onboarding, morning briefing, transcript processor, evening digest) |
| Rep | A sales development representative (SDR) on the team |
| Skill | A self-contained module with its own SKILL.md, scripts, and examples |
| Shared skill | A skill used by multiple AUTX modules (fireflies-client, sfdc-client, etc.) |
| Ledger | The JSON file tracking which transcripts have been processed (`config/ledger.json`) |
| Schema cache | Cached SFDC Event field definitions (`config/schema_cache.json`) |
| Extraction | The process of using Claude to pull structured field values from a transcript |
| Confidence score | A 0.0–1.0 value indicating how certain Claude is about an extracted field value |
| Approval flow | The email-based review step where reps confirm or correct extracted fields |
| Auto-approve | When a rep doesn't reply within the timeout window, the record is logged automatically |
| Gap report | Section of the evening digest showing meetings that happened but weren't logged |
