/**
 * get-transcript.js
 *
 * Retrieves full transcript data including sentences, summary, and analytics.
 *
 * Usage:
 *   node scripts/get-transcript.js --key "ff-api-key" --id "ASxwZxCstx"
 *
 * Dependencies:
 *   - Fireflies GraphQL API (see SKILL.md)
 *   - validate-key.js (re-exports graphqlRequest)
 */

import { parseArgs } from 'node:util';
import { graphqlRequest } from './validate-key.js';

const QUERY = `
  query Transcript($transcriptId: String!) {
    transcript(id: $transcriptId) {
      id
      title
      date
      duration
      organizer_email
      transcript_url
      audio_url
      meeting_attendees {
        displayName
        email
        phoneNumber
        name
      }
      speakers {
        id
        name
      }
      sentences {
        index
        speaker_name
        speaker_id
        text
        raw_text
        start_time
        end_time
        ai_filters {
          task
          pricing
          metric
          question
          date_and_time
          sentiment
        }
      }
      summary {
        keywords
        action_items
        outline
        shorthand_bullet
        overview
        bullet_gist
        gist
        short_summary
        short_overview
        meeting_type
        topics_discussed
      }
      analytics {
        sentiments {
          negative_pct
          neutral_pct
          positive_pct
        }
        speakers {
          speaker_id
          name
          duration
          word_count
          longest_monologue
          questions
          words_per_minute
        }
      }
    }
  }
`;

// --- Main ---

async function main() {
  const { values } = parseArgs({
    options: {
      key: { type: 'string' },
      id: { type: 'string' },
    },
    strict: true,
  });

  if (!values.key || !values.id) {
    console.error('[ERROR] [fireflies-client] --key and --id are required');
    process.exit(1);
  }

  const transcript = await getTranscript({ apiKey: values.key, transcriptId: values.id });
  console.log(JSON.stringify(transcript, null, 2));
}

// --- Core ---

/**
 * Retrieves a full transcript by ID.
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {string} opts.transcriptId
 * @returns {Promise<object>} Full transcript with sentences, summary, and analytics
 */
export async function getTranscript({ apiKey, transcriptId }) {
  let data;
  try {
    data = await graphqlRequest(apiKey, QUERY, { transcriptId });
  } catch (err) {
    if (err.message.includes('object_not_found')) {
      throw new Error(`object_not_found: Transcript ${transcriptId} does not exist or is not accessible`);
    }
    throw err;
  }

  if (!data.transcript) {
    throw new Error(`object_not_found: Transcript ${transcriptId} returned empty`);
  }

  return data.transcript;
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [fireflies-client] ${err.message}`);
    process.exit(1);
  });
}
