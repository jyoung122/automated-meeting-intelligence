# AUTX-1: Rep Onboarding

## Purpose

One-time setup per sales rep. Collects Fireflies API key, maps to SFDC user, validates integrations, and stores configuration for use by all other AUTX modules.

## Trigger

Manual — run via Claude Code session when adding a new rep.

## Dependencies

- `skills/fireflies-client` — validate API key
- `skills/sfdc-client` — lookup SFDC User ID
- `skills/outlook-email` — send welcome confirmation

## Inputs

| Input | Source | Required |
|-------|--------|----------|
| Rep full name | Operator provides | Yes |
| Rep email address | Operator provides | Yes |
| Fireflies API key | Rep provides (Settings → Integrations → Developer) | Yes |
| SFDC User ID | Auto-lookup by email, or operator provides | Yes |

## Workflow

1. Collect rep name and email from operator
2. Validate Fireflies API key:
   - Call `fireflies-client/scripts/validate-key.js` with the provided key
   - Must return valid user data matching the rep's email
   - If invalid, prompt operator to re-enter
3. Lookup SFDC User ID:
   - Call `sfdc-client/scripts/lookup-user.js` with rep email
   - If no match, prompt operator to provide SFDC User ID manually
4. Write config entry:
   - Encrypt the Fireflies API key before storage
   - Append to `config/config.json` under `reps[]`
   - Set `active: true` and `onboarded_at` timestamp
5. Send welcome email:
   - Call `outlook-email/scripts/send-email.js` with welcome template
   - Confirm Fireflies auto-capture is enabled on their account
   - Explain what AUTX will do (morning briefings, auto-logging, evening digest)
6. Log onboarding completion

## Output

- New entry in `config/config.json`
- Welcome email sent to rep
- Validation log entry

## Error Handling

| Error | Action |
|-------|--------|
| Invalid Fireflies key | Prompt operator to re-enter; provide instructions for where to find the key |
| No SFDC user match | Prompt for manual SFDC User ID entry |
| Email send failure | Log warning, continue — email is informational |
| Config file locked/corrupted | Alert operator, do not overwrite existing config |

## Validation Checklist

Before marking onboarding complete, verify:
- [ ] Fireflies API key returns valid user data
- [ ] SFDC User ID resolves to an active user
- [ ] Config entry written with all required fields
- [ ] Welcome email sent successfully
