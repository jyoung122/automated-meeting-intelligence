# Fireflies Client

## Purpose

Shared skill providing all Fireflies.ai GraphQL API interactions. Used by AUTX-1 (validation), AUTX-3 (transcript polling and retrieval).

## API Details

- **Endpoint:** `https://api.fireflies.ai/graphql`
- **Auth:** Bearer token (per-rep API key)
- **Format:** GraphQL (POST requests with JSON body)
- **Rate limits:** Vary by plan (Free: limited, Business: higher)

## Available Operations

### 1. Validate API Key

Confirms a Fireflies API key is valid and returns user info.

**Script:** `scripts/validate-key.js`

```graphql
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
```

### 2. List Recent Transcripts

Returns transcripts for the authenticated user, filtered by date.

**Script:** `scripts/list-transcripts.js`

```graphql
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
```

**Filtering:** The API returns transcripts in reverse chronological order. Use `limit` to control count. Date filtering is done client-side after retrieval.

### 3. Get Full Transcript

Returns complete transcript data including sentences, summary, and analytics.

**Script:** `scripts/get-transcript.js`

```graphql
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
```

## Request Pattern

All requests follow the same pattern:

```javascript
const response = await fetch('https://api.fireflies.ai/graphql', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${apiKey}`
  },
  body: JSON.stringify({
    query: graphqlQuery,
    variables: variables
  })
});
```

## Error Handling

| Error Code | Meaning | Action |
|-----------|---------|--------|
| `object_not_found` | Transcript ID doesn't exist or no access | Skip transcript, log warning |
| `authentication_error` | Invalid or expired API key | Mark rep `auth_error`, alert operator |
| `rate_limit_exceeded` | Too many requests | Back off, retry after delay |
| Network error | API unreachable | Retry with exponential backoff (max 3 attempts) |

## Notes

- Fireflies API keys do not expire — no refresh logic needed
- Webhooks (Day 2) fire only for meetings owned by the authenticated user
- Transcript sentences include timestamps in seconds from meeting start
- Speaker names are accurate for Google Meet and Zoom; other platforms use "Speaker 1", "Speaker 2"
