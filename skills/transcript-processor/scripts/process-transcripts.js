/**
 * process-transcripts.js
 * 
 * AUTX-3: Main transcript processing pipeline.
 * Runs the five-phase loop: Poll → Extract → Approve → Parse → Log
 * 
 * Usage:
 *   node scripts/process-transcripts.js                    # Full run, all reps
 *   node scripts/process-transcripts.js --rep rep-001      # Single rep
 *   node scripts/process-transcripts.js --phase poll       # Run specific phase only
 *   node scripts/process-transcripts.js --dry-run          # Extract but don't write to SFDC
 * 
 * Dependencies:
 *   - ../../../config/config.json
 *   - ../../../config/schema_cache.json
 *   - ../../../config/ledger.json
 *   - ../../fireflies-client/scripts/list-transcripts.js
 *   - ../../fireflies-client/scripts/get-transcript.js
 *   - ../../sfdc-client/scripts/match-attendees.js
 *   - ../../sfdc-client/scripts/create-event.js
 *   - ../../field-extractor/scripts/build-prompt.js
 *   - ../../field-extractor/scripts/extract-fields.js
 *   - ../../field-extractor/scripts/parse-corrections.js
 *   - ../../outlook-email/scripts/send-email.js
 *   - ../../outlook-email/scripts/read-replies.js
 */

// TODO: Implement five-phase processing pipeline
