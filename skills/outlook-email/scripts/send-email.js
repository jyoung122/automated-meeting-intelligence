/**
 * send-email.js
 *
 * Sends an email via the local Outlook application on macOS using AppleScript.
 * No SMTP server, no MS Graph API — uses whatever account is signed into Outlook.
 *
 * Usage:
 *   node scripts/send-email.js --to "jane@co.com" --subject "Test" --body "Hello"
 *   node scripts/send-email.js --to "jane@co.com,tom@co.com" --subject "Test" --body "<b>Hi</b>" --html
 *
 * Dependencies:
 *   - macOS with Microsoft Outlook installed and signed in
 */

import { parseArgs } from 'node:util';
import { execSync } from 'node:child_process';
import { writeFileSync, unlinkSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// --- Main ---

async function main() {
  const { values } = parseArgs({
    options: {
      to: { type: 'string' },
      cc: { type: 'string' },
      subject: { type: 'string' },
      body: { type: 'string' },
      html: { type: 'boolean', default: false },
      importance: { type: 'string', default: 'normal' },
    },
    strict: true,
  });

  if (!values.to || !values.subject || !values.body) {
    console.error('[ERROR] [outlook-email] --to, --subject, and --body are required');
    process.exit(1);
  }

  await sendEmail({
    to: values.to.split(',').map((e) => e.trim()),
    cc: values.cc ? values.cc.split(',').map((e) => e.trim()) : [],
    subject: values.subject,
    body: values.body,
    isHtml: values.html,
    importance: values.importance,
  });

  console.log(`[INFO] [outlook-email] Sent to ${values.to}: ${values.subject}`);
}

// --- Core ---

/**
 * Sends an email via local Outlook using AppleScript.
 * @param {object} opts
 * @param {string|string[]} opts.to - Recipient email(s)
 * @param {string|string[]} [opts.cc] - CC recipient email(s)
 * @param {string} opts.subject - Email subject line
 * @param {string} opts.body - Email body (plain text or HTML)
 * @param {boolean} [opts.isHtml=false] - Set true to send as HTML
 * @param {string} [opts.importance='normal'] - 'low', 'normal', or 'high'
 */
export async function sendEmail({ to, cc = [], subject, body, isHtml = false, importance = 'normal' }) {
  const toList = Array.isArray(to) ? to : [to];
  const ccList = Array.isArray(cc) ? cc : (cc ? [cc] : []);

  // Write body to a temp file — AppleScript has quoting issues with long multiline content
  const bodyTempPath = join(tmpdir(), `autx-body-${randomUUID()}.txt`);
  const scriptTempPath = join(tmpdir(), `autx-send-${randomUUID()}.scpt`);

  try {
    writeFileSync(bodyTempPath, body, 'utf8');

    const script = buildSendScript({
      toList,
      ccList,
      subject,
      bodyTempPath,
      isHtml,
      importance,
    });

    writeFileSync(scriptTempPath, script, 'utf8');

    try {
      execSync(`osascript ${scriptTempPath}`, { stdio: 'pipe' });
    } catch (err) {
      // Outlook may need a moment to initialise — retry once
      execSync(`osascript ${scriptTempPath}`, { stdio: 'pipe' });
    }
  } finally {
    // Clean up temp files regardless of success or failure
    for (const p of [bodyTempPath, scriptTempPath]) {
      try { unlinkSync(p); } catch (_) {}
    }
  }
}

/**
 * Builds the AppleScript string for creating and sending an Outlook message.
 * Body content is read from a temp file to avoid shell-quoting issues.
 */
function buildSendScript({ toList, ccList, subject, bodyTempPath, isHtml, importance }) {
  // Escape double quotes in subject for AppleScript string literal
  const safeSubject = subject.replace(/"/g, '\\"');

  // Build recipient blocks
  const toRecipients = toList
    .map((email) => `make new to recipient at newMsg with properties {email address:{address:"${email}"}}`)
    .join('\n    ');

  const ccRecipients = ccList
    .map((email) => `make new cc recipient at newMsg with properties {email address:{address:"${email}"}}`)
    .join('\n    ');

  // Map importance string to Outlook AppleScript constant
  const importanceMap = { low: 'low', normal: 'normal', high: 'high' };
  const outlookImportance = importanceMap[importance] ?? 'normal';

  // Body is read from file to handle multi-line and special characters safely
  const bodyProperty = isHtml ? 'html body' : 'content';

  return `
set bodyContent to do shell script "cat ${bodyTempPath}"

tell application "Microsoft Outlook"
  set newMsg to make new outgoing message
  set subject of newMsg to "${safeSubject}"
  set ${bodyProperty} of newMsg to bodyContent
  set importance of newMsg to ${outlookImportance}
  ${toRecipients}
  ${ccRecipients}
  send newMsg
end tell
`.trim();
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [outlook-email] ${err.message}`);
    process.exit(1);
  });
}
