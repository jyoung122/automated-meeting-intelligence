/**
 * send-html-email.js
 *
 * Convenience wrapper for sending HTML emails via local Outlook.
 * Accepts either an HTML file path or inline HTML string.
 *
 * Usage:
 *   node scripts/send-html-email.js --to "team@co.com" --subject "Digest" --html-file templates/evening-digest.html
 *   node scripts/send-html-email.js --to "team@co.com" --subject "Test" --html "<h1>Hello</h1>"
 *
 * Dependencies:
 *   - send-email.js
 */

import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { sendEmail } from './send-email.js';

// --- Main ---

async function main() {
  const { values } = parseArgs({
    options: {
      to: { type: 'string' },
      cc: { type: 'string' },
      subject: { type: 'string' },
      'html-file': { type: 'string' },
      html: { type: 'string' },
      importance: { type: 'string', default: 'normal' },
    },
    strict: true,
  });

  if (!values.to || !values.subject) {
    console.error('[ERROR] [outlook-email] --to and --subject are required');
    process.exit(1);
  }

  if (!values['html-file'] && !values.html) {
    console.error('[ERROR] [outlook-email] Either --html-file or --html is required');
    process.exit(1);
  }

  await sendHtmlEmail({
    to: values.to.split(',').map((e) => e.trim()),
    cc: values.cc ? values.cc.split(',').map((e) => e.trim()) : [],
    subject: values.subject,
    htmlFile: values['html-file'],
    html: values.html,
    importance: values.importance,
  });

  console.log(`[INFO] [outlook-email] HTML email sent to ${values.to}: ${values.subject}`);
}

// --- Core ---

/**
 * Sends an HTML email via local Outlook.
 * @param {object} opts
 * @param {string|string[]} opts.to - Recipient email(s)
 * @param {string|string[]} [opts.cc] - CC recipient email(s)
 * @param {string} opts.subject - Email subject line
 * @param {string} [opts.htmlFile] - Path to an HTML file to use as body
 * @param {string} [opts.html] - Inline HTML string to use as body
 * @param {string} [opts.importance='normal'] - 'low', 'normal', or 'high'
 */
export async function sendHtmlEmail({ to, cc, subject, htmlFile, html, importance = 'normal' }) {
  let body;
  if (htmlFile) {
    body = readFileSync(htmlFile, 'utf8');
  } else if (html) {
    body = html;
  } else {
    throw new Error('Either htmlFile or html must be provided');
  }

  return sendEmail({ to, cc, subject, body, isHtml: true, importance });
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [outlook-email] ${err.message}`);
    process.exit(1);
  });
}
