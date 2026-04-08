# Field Extractor

## Purpose

Shared skill that handles all Claude API interactions for AUTX. Builds dynamic extraction prompts from SFDC schema, executes field extraction from transcripts, parses rep corrections from email replies, and generates collaboration insights for the evening digest.

## Dependencies

- Claude API (via Claude Code — no separate API key management needed)
- `config/schema_cache.json` — SFDC Event field schema

## Available Operations

### 1. Build Extraction Prompt — `scripts/build-prompt.js`

Dynamically constructs the system prompt and user message for Claude-based field extraction. Adapts automatically when the SFDC schema changes (e.g., CEO adds field #26).

**Input:**

| Param | Source |
|-------|--------|
| SFDC Event field schema | `config/schema_cache.json` |
| Full transcript (sentences + summary) | Fireflies API response |
| Meeting metadata (attendees, duration, date) | Fireflies API response |
| SFDC context (matched Contacts, Accounts, Opportunities) | `sfdc-client/scripts/match-attendees.js` output |

**Output:** Complete prompt object ready for Claude API call.

**System Prompt Template:**

```
You are an AI assistant that extracts structured CRM data from sales
meeting transcripts. You will receive:

1. A meeting transcript with speaker labels and timestamps
2. A Fireflies-generated summary (keywords, action items, overview)
3. Meeting metadata (attendees, duration, date)
4. The SFDC Event field schema with field names, types, and valid
   picklist values
5. Existing SFDC context (Account, Contact, Opportunity details)

Your task: Extract values for each SFDC field from the transcript.

RULES:
- For picklist fields, use ONLY the provided valid values. If no
  match, return null.
- For text fields, be concise and factual. No embellishment.
- For currency fields, return numeric values only (no $ symbols).
- For date fields, return ISO 8601 format.
- For lookup fields (WhoId, WhatId), use IDs from SFDC context.
- If a field value cannot be determined, return null. Do not guess.
- Include a confidence score (0.0-1.0) for each field.
- Return ONLY valid JSON. No markdown, no explanation.

Return JSON with three keys:
  "fields":     { sfdc_field_api_name: extracted_value, ... }
  "confidence": { sfdc_field_api_name: 0.0-1.0, ... }
  "notes":      "string with extraction notes or ambiguities"
```

**Dynamic Schema Injection:**

The prompt includes the full field schema filtered to `createable: true` fields:

```
SFDC EVENT FIELD SCHEMA:
[
  {
    "name": "Subject",
    "label": "Subject",
    "type": "string",
    "required": true,
    "maxLength": 255,
    "picklistValues": []
  },
  {
    "name": "Deal_Stage__c",
    "label": "Deal Stage",
    "type": "picklist",
    "required": false,
    "picklistValues": ["Prospecting", "Qualification", "Proposal",
                       "Negotiation", "Closed Won", "Closed Lost"]
  },
  ...
]
```

### 2. Extract Fields — `scripts/extract-fields.js`

Executes the Claude API call with the built prompt and parses the response.

**Input:** Prompt object from `build-prompt.js`

**Output:**

```json
{
  "fields": {
    "Subject": "Discovery Call — Acme Corp",
    "Deal_Stage__c": "Qualification",
    "Budget__c": 200000,
    ...
  },
  "confidence": {
    "Subject": 0.98,
    "Deal_Stage__c": 0.75,
    "Budget__c": 0.92,
    ...
  },
  "notes": "Budget confidence high as explicit dollar amount stated."
}
```

**Post-extraction validation:**

1. Parse JSON response (strip markdown fences if present)
2. Validate picklist values against schema — reject invalid values (set to null)
3. Validate required fields are non-null
4. Validate date formats
5. Compute average confidence score
6. Flag fields below `autx3_confidence_warn_threshold` (default 0.5)

### 3. Parse Corrections — `scripts/parse-corrections.js`

Parses a rep's email reply containing natural language corrections and maps them back to SFDC field names.

**Input:**

| Param | Description |
|-------|-------------|
| `replyText` | The body of the rep's email reply |
| `currentFields` | The current extracted field values (JSON) |
| `schema` | The SFDC field schema with picklist values |

**System Prompt:**

```
You are parsing a sales rep's email reply that contains corrections
to auto-extracted SFDC Event fields.

You are given:
1. The current extracted field values
2. The SFDC field schema with valid picklist values
3. The rep's reply text

Return a JSON object with ONLY the fields that need to be updated.
Map natural language corrections to exact SFDC field API names and
valid picklist values.

If the reply is an approval with no corrections (e.g., "approved",
"looks good", "yes", "lgtm"), return an empty object: {}

CURRENT FIELDS:
{current_fields_json}

VALID PICKLIST VALUES:
{schema_picklist_values}

REP REPLY:
{reply_text}

Return ONLY valid JSON. No markdown, no explanation.
```

**Output:**

```json
{
  "Timeline__c": "Q2 2026",
  "Champion__c": "John Davis"
}
```

Empty object `{}` means approval with no corrections.

### 4. Generate Insights — `scripts/generate-insights.js`

Generates collaboration insights for the AUTX-4 evening digest by analyzing the day's meetings across all reps.

**Input:**

| Param | Description |
|-------|-------------|
| `todaysMeetings` | Array of all meetings logged today with rep, contact, account, and topics |
| `opportunities` | Active opportunities across all reps |

**System Prompt:**

```
You are analyzing today's sales team activity to identify
collaboration opportunities and highlights.

Given the day's meetings across all reps, identify:

1. ACCOUNT OVERLAP: Multiple reps engaging the same account
   from different angles. Suggest coordination.

2. WARM INTROS: A rep's contact mentioned another company or
   person that maps to another rep's territory. Surface the
   intro opportunity.

3. HIGHLIGHTS: Deals that advanced, large budgets uncovered,
   new opportunities, notable action items.

Return JSON with two keys:
  "collaboration_alerts": [
    {
      "type": "account_overlap" | "warm_intro",
      "reps": ["Rep A", "Rep B"],
      "account": "Account name (if applicable)",
      "insight": "Description of the opportunity",
      "action": "Specific recommended next step"
    }
  ],
  "highlights": ["highlight string 1", "highlight string 2"]

If no collaboration opportunities exist, return empty arrays.
Return ONLY valid JSON.
```

**Output:**

```json
{
  "collaboration_alerts": [
    {
      "type": "account_overlap",
      "reps": ["Jane Smith", "Tom Rivera"],
      "account": "Acme Corp",
      "insight": "Both engaging Acme from different departments.",
      "action": "Schedule joint strategy sync"
    }
  ],
  "highlights": [
    "Jane uncovered $200K budget at Acme",
    "Tom advanced Apex Systems to Negotiation stage"
  ]
}
```

## Error Handling

| Error | Action |
|-------|--------|
| Claude API returns non-JSON | Strip markdown fences, retry parse; if fails, log `extraction_failed` |
| Claude API timeout | Retry once with shorter transcript (summary only) |
| Invalid picklist value in extraction | Set field to null, log warning |
| Parse-corrections returns ambiguous result | Treat as "no corrections", keep original fields |
| Insights generation fails | Send digest without collaboration section |

## Notes

- All Claude calls use the Claude Code environment — no separate API key management
- Extraction quality improves significantly when SFDC context (existing Contact/Account/Opp data) is included
- For very long transcripts (>60 min), consider sending only the summary + key sentences (filtered by Fireflies ai_filters) rather than full sentences to stay within context limits
- The dynamic schema approach means zero code changes when the CEO adds new fields — just refresh the schema cache
