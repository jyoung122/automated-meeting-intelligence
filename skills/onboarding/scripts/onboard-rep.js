/**
 * onboard-rep.js
 * 
 * AUTX-1: Onboard a new sales rep into the AUTX system.
 * 
 * Usage:
 *   node scripts/onboard-rep.js --name "Jane Smith" --email "jane@company.com" --ff-key "ff-api-key-here"
 * 
 * Steps:
 *   1. Validate Fireflies API key via fireflies-client
 *   2. Lookup SFDC User ID via sfdc-client
 *   3. Encrypt and store config entry
 *   4. Send welcome email via outlook-email
 * 
 * Dependencies:
 *   - ../../../config/config.json (read/write)
 *   - ../../fireflies-client/scripts/validate-key.js
 *   - ../../sfdc-client/scripts/lookup-user.js
 *   - ../../outlook-email/scripts/send-email.js
 */

// TODO: Implement onboarding flow
