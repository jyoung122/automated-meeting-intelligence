/**
 * list-transcripts.js
 *
 * Lists recent transcripts for a Fireflies API key, with optional date filtering.
 *
 * Usage:
 *   node scripts/list-transcripts.js --key "ff-api-key" --limit 10 --since "2026-04-07"
 *
 * Dependencies:
 *   - Fireflies GraphQL API (see SKILL.md)
 *   - validate-key.js (re-exports graphqlRequest)
 */

import { parseArgs } from 'node:util';
import { graphqlRequest } from './validate-key.js';

const QUERY = `
  query Transcripts($limit: Int) {
    transcripts(limit: $limit) {
      id
      title
      date
      duration
      organizer_email
      participants
      fireflies_users
      meeting_attendees {
        displayName
        email
      }
    }
  }
`;

// --- Main ---

async function main() {
  const { values } = parseArgs({
    options: {
      key: { type: 'string' },
      limit: { type: 'string', default: '10' },
      since: { type: 'string' },
    },
    strict: true,
  });

  if (!values.key) {
    console.error('[ERROR] [fireflies-client] --key is required');
    process.exit(1);
  }

  const limit = parseInt(values.limit, 10);
  const transcripts = await listTranscripts({
    apiKey: values.key,
    limit,
    since: values.since,
  });

  console.log(JSON.stringify(transcripts, null, 2));
}

// --- Core ---

/**
 * Lists transcripts for a Fireflies API key.
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {number} [opts.limit=10]
 * @param {string} [opts.since] ISO date string — filters client-side (API returns reverse-chron)
 * @returns {Promise<Array>} Array of transcript summaries
 */
export async function listTranscripts({ apiKey, limit = 10, since }) {
  const data = await graphqlRequest(apiKey, QUERY, { limit });
  let transcripts = data.transcripts ?? [];

  // Client-side date filter — API doesn't support server-side date filtering
  if (since) {
    const sinceMs = new Date(since).getTime();
    transcripts = transcripts.filter((t) => {
      // date is a Unix timestamp in milliseconds from Fireflies
      const meetingMs = typeof t.date === 'number' ? t.date : new Date(t.date).getTime();
      return meetingMs >= sinceMs;
    });
  }

  return transcripts;
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [fireflies-client] ${err.message}`);
    process.exit(1);
  });
}
