/**
 * generate-digest.js
 * 
 * AUTX-4: Generate and send the company-wide evening activity digest.
 * 
 * Usage:
 *   node scripts/generate-digest.js                     # Today's digest
 *   node scripts/generate-digest.js --date 2026-04-08   # Specific date
 *   node scripts/generate-digest.js --preview            # Generate but don't send
 * 
 * Steps:
 *   1. Query SFDC for all logged and scheduled Events today
 *   2. Compute per-rep metrics and identify gaps
 *   3. Generate collaboration insights via Claude
 *   4. Compile HTML email from template
 *   5. Send to all recipients
 * 
 * Dependencies:
 *   - ../../../config/config.json
 *   - ../../../config/ledger.json
 *   - ../../sfdc-client/scripts/query.js
 *   - ../../field-extractor/scripts/generate-insights.js
 *   - ../../outlook-email/scripts/send-email.js
 *   - ../../../templates/evening-digest.html
 */

// TODO: Implement evening digest generation
