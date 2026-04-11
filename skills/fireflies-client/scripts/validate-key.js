/**
 * validate-key.js
 *
 * Validates a Fireflies API key and returns the authenticated user's profile.
 *
 * Usage:
 *   node scripts/validate-key.js --key "ff-api-key"
 *
 * Dependencies:
 *   - Fireflies GraphQL API (see SKILL.md)
 */

import { parseArgs } from 'node:util';

const FIREFLIES_ENDPOINT = 'https://api.fireflies.ai/graphql';

const QUERY = `
  query {
    user {
      user_id
      email
      name
      num_transcripts
      recent_meeting
      minutes_consumed
      is_admin
    }
  }
`;

// --- Main ---

async function main() {
  const { values } = parseArgs({
    options: { key: { type: 'string' } },
    strict: true,
  });

  if (!values.key) {
    console.error('[ERROR] [fireflies-client] --key is required');
    process.exit(1);
  }

  const user = await validateKey(values.key);
  console.log(JSON.stringify(user, null, 2));
}

// --- Core ---

/** Validates a Fireflies API key. Returns user profile on success, throws on auth failure. */
export async function validateKey(apiKey) {
  const data = await graphqlRequest(apiKey, QUERY, {});
  return data.user;
}

/** Executes a GraphQL POST request against the Fireflies API with retry on transient errors. */
export async function graphqlRequest(apiKey, query, variables, attempt = 1) {
  let response;
  try {
    response = await fetch(FIREFLIES_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ query, variables }),
    });
  } catch (networkErr) {
    // Retry up to 3 times with exponential backoff for transient network failures
    if (attempt < 3) {
      await sleep(1000 * attempt);
      return graphqlRequest(apiKey, query, variables, attempt + 1);
    }
    throw new Error(`Network error after ${attempt} attempts: ${networkErr.message}`);
  }

  const json = await response.json();

  if (json.errors?.length) {
    const errCode = json.errors[0]?.extensions?.code;
    if (errCode === 'authentication_error') {
      throw new Error('authentication_error: API key is invalid or revoked');
    }
    if (errCode === 'rate_limit_exceeded') {
      if (attempt < 3) {
        await sleep(2000 * attempt);
        return graphqlRequest(apiKey, query, variables, attempt + 1);
      }
      throw new Error('rate_limit_exceeded: Too many requests to Fireflies API');
    }
    throw new Error(`Fireflies API error: ${json.errors[0].message}`);
  }

  return json.data;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [fireflies-client] ${err.message}`);
    process.exit(1);
  });
}
