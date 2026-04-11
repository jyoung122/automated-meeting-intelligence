/**
 * read-replies.js
 *
 * Checks the local Outlook inbox for emails matching a subject filter and date range.
 * Used by AUTX-3 to check for rep replies to approval emails.
 *
 * Usage:
 *   node scripts/read-replies.js --subject-filter "Review & approve" --since "2026-04-08T12:00:00Z"
 *   node scripts/read-replies.js --subject-filter "Review & approve" --since "2026-04-08T12:00" --mark-as-read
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
      'subject-filter': { type: 'string' },
      'from-filter': { type: 'string' },
      since: { type: 'string' },
      'unread-only': { type: 'boolean', default: true },
      'mark-as-read': { type: 'boolean', default: false },
    },
    strict: true,
  });

  if (!values['subject-filter'] || !values.since) {
    console.error('[ERROR] [outlook-email] --subject-filter and --since are required');
    process.exit(1);
  }

  const replies = await readReplies({
    subjectFilter: values['subject-filter'],
    fromFilter: values['from-filter'],
    since: values.since,
    unreadOnly: values['unread-only'],
    markAsRead: values['mark-as-read'],
  });

  console.log(JSON.stringify(replies, null, 2));
}

// --- Core ---

/**
 * Reads emails from the local Outlook inbox matching the given criteria.
 * Returns an empty array on error (read failure is treated as "no replies yet").
 *
 * @param {object} opts
 * @param {string} opts.subjectFilter - Substring to match in subject line
 * @param {string} [opts.fromFilter] - Filter by sender email address
 * @param {string} opts.since - ISO datetime — only return emails received after this
 * @param {boolean} [opts.unreadOnly=true] - Only return unread emails
 * @param {boolean} [opts.markAsRead=true] - Mark matched emails as read after retrieval
 * @returns {Promise<Array<{from, subject, body, receivedAt, isRead}>>}
 */
export async function readReplies({
  subjectFilter,
  fromFilter,
  since,
  unreadOnly = true,
  markAsRead = true,
}) {
  const outputPath = join(tmpdir(), `autx-replies-${randomUUID()}.json`);
  const scriptPath = join(tmpdir(), `autx-read-${randomUUID()}.scpt`);

  try {
    const sinceAppleScript = isoToAppleScriptDate(since);
    const script = buildReadScript({
      subjectFilter,
      fromFilter,
      sinceAppleScript,
      unreadOnly,
      markAsRead,
      outputPath,
    });

    writeFileSync(scriptPath, script, 'utf8');

    try {
      execSync(`osascript ${scriptPath}`, { stdio: 'pipe' });
    } catch (err) {
      // Log warning and return empty — read failure should never block the pipeline
      console.warn(`[WARN] [outlook-email] Failed to read inbox: ${err.message}`);
      return [];
    }

    // Script writes JSON to outputPath
    const { readFileSync } = await import('node:fs');
    const raw = readFileSync(outputPath, 'utf8').trim();
    return raw ? JSON.parse(raw) : [];
  } catch (parseErr) {
    console.warn(`[WARN] [outlook-email] Failed to parse inbox results: ${parseErr.message}`);
    return [];
  } finally {
    for (const p of [scriptPath, outputPath]) {
      try { unlinkSync(p); } catch (_) {}
    }
  }
}

/**
 * Builds the AppleScript that searches the Outlook inbox and writes matches as JSON.
 * JSON is written to a temp file because AppleScript stdout is unreliable for large bodies.
 */
function buildReadScript({ subjectFilter, fromFilter, sinceAppleScript, unreadOnly, markAsRead, outputPath }) {
  const unreadCheck = unreadOnly ? 'and (not is read of aMsg)' : '';
  const fromCheck = fromFilter
    ? `and (address of (email address of sender of aMsg) contains "${fromFilter}")`
    : '';

  // markAsRead block — only emitted when requested
  const markBlock = markAsRead
    ? `set is read of aMsg to true`
    : '';

  return `
set sinceDate to date "${sinceAppleScript}"
set results to {}

tell application "Microsoft Outlook"
  set allMsgs to messages of inbox
  repeat with aMsg in allMsgs
    try
      set msgDate to time received of aMsg
      set msgSubject to subject of aMsg
      if msgDate >= sinceDate and msgSubject contains "${subjectFilter.replace(/"/g, '\\"')}" ${unreadCheck} ${fromCheck} then
        set msgFrom to address of (email address of sender of aMsg)
        set msgBody to content of aMsg
        set msgRead to is read of aMsg
        ${markBlock}
        set msgEntry to "{" & ¬
          "\\"from\\":\\"" & msgFrom & "\\"," & ¬
          "\\"subject\\":\\"" & my escapeJson(msgSubject) & "\\"," & ¬
          "\\"receivedAt\\":\\"" & my dateToISO(msgDate) & "\\"," & ¬
          "\\"isRead\\":" & (msgRead as string) & ¬
          "}"
        set end of results to msgEntry
      end if
    end try
  end repeat
end tell

-- Build JSON array from results
set jsonArray to "["
set itemCount to count of results
repeat with i from 1 to itemCount
  set jsonArray to jsonArray & (item i of results)
  if i < itemCount then set jsonArray to jsonArray & ","
end repeat
set jsonArray to jsonArray & "]"

-- Write to output file (more reliable than stdout for large content)
set fileRef to open for access POSIX file "${outputPath}" with write permission
write jsonArray to fileRef
close access fileRef

-- Helper: escape JSON string (handles double quotes and backslashes)
on escapeJson(str)
  set output to ""
  repeat with c in (characters of str)
    if c = "\\"" then
      set output to output & "\\\\\\""
    else if c = "\\" then
      set output to output & "\\\\\\\\"
    else
      set output to output & c
    end if
  end repeat
  return output
end escapeJson

-- Helper: format AppleScript date as ISO 8601
on dateToISO(d)
  set y to year of d as string
  set mo to (month of d as integer)
  set dy to day of d
  set h to hours of d
  set mi to minutes of d
  set s to seconds of d
  return y & "-" & my pad2(mo) & "-" & my pad2(dy) & "T" & my pad2(h) & ":" & my pad2(mi) & ":" & my pad2(s) & "Z"
end dateToISO

on pad2(n)
  if n < 10 then return "0" & (n as string)
  return n as string
end pad2
`.trim();
}

/**
 * Converts an ISO 8601 datetime string to the AppleScript date format:
 * "April 8, 2026 12:00:00 PM"
 */
function isoToAppleScriptDate(isoString) {
  const d = new Date(isoString);
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const month = months[d.getUTCMonth()];
  const day = d.getUTCDate();
  const year = d.getUTCFullYear();
  let hours = d.getUTCHours();
  const minutes = d.getUTCMinutes();
  const seconds = d.getUTCSeconds();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const pad = (n) => String(n).padStart(2, '0');
  return `${month} ${day}, ${year} ${pad(hours)}:${pad(minutes)}:${pad(seconds)} ${ampm}`;
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [outlook-email] ${err.message}`);
    process.exit(1);
  });
}
