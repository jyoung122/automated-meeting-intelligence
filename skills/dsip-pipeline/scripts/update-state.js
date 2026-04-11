/**
 * update-state.js
 *
 * Updates dsip-ledger.json and dsip-state.json after Claude Code extracts data
 * from a meeting transcript. Called by Claude Code after each extraction run.
 *
 * Usage:
 *   node scripts/update-state.js --op add-meeting --data '{"transcript_id":"...","pod_id":"...",...}'
 *   node scripts/update-state.js --op set-recommendations --pod pod-001 --data '[{...}]'
 *   node scripts/update-state.js --op close-item --pod pod-001 --item-description "Send proposal"
 *
 * Dependencies:
 *   - config/dsip-ledger.json
 *   - config/dsip-state.json
 */

import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '../../..');
const LEDGER_PATH = join(ROOT, 'config/dsip-ledger.json');
const STATE_PATH = join(ROOT, 'config/dsip-state.json');

// --- Main ---

async function main() {
  const { values } = parseArgs({
    options: {
      op: { type: 'string' },
      pod: { type: 'string' },
      data: { type: 'string' },
      'item-description': { type: 'string' },
    },
    strict: true,
  });

  if (!values.op) {
    console.error('[ERROR] [update-state] --op is required (add-meeting|set-recommendations|close-item)');
    process.exit(1);
  }

  switch (values.op) {
    case 'add-meeting':
      addMeeting(JSON.parse(values.data));
      break;
    case 'set-recommendations':
      if (!values.pod) {
        console.error('[ERROR] [update-state] --pod is required for set-recommendations');
        process.exit(1);
      }
      setRecommendations(values.pod, JSON.parse(values.data));
      break;
    case 'close-item':
      if (!values.pod || !values['item-description']) {
        console.error('[ERROR] [update-state] --pod and --item-description are required for close-item');
        process.exit(1);
      }
      closeItem(values.pod, values['item-description']);
      break;
    default:
      console.error(`[ERROR] [update-state] Unknown op: ${values.op}`);
      process.exit(1);
  }
}

// --- Operations ---

/**
 * Records Claude's extraction output for a meeting into the ledger.
 * Expected data shape matches the extraction prompt output in SKILL.md.
 *
 * @param {object} data
 * @param {string} data.transcript_id
 * @param {string} data.pod_id
 * @param {Array}  data.attendees
 * @param {Array}  data.action_items
 * @param {string} data.demo_status
 * @param {boolean} data.had_agenda
 * @param {boolean} data.had_recap
 * @param {Array}  data.next_steps
 * @param {Array}  data.key_accounts_mentioned
 * @param {Array}  data.open_items
 */
export function addMeeting(data) {
  const ledger = loadLedger();

  if (!ledger.meetings[data.transcript_id]) {
    console.warn(`[WARN] [update-state] Transcript ${data.transcript_id} not in ledger — creating entry`);
    ledger.meetings[data.transcript_id] = {
      transcript_id: data.transcript_id,
      pod_id: data.pod_id,
      ingested_at: new Date().toISOString(),
    };
  }

  ledger.meetings[data.transcript_id] = {
    ...ledger.meetings[data.transcript_id],
    status: 'extracted',
    extracted_at: new Date().toISOString(),
    attendees: data.attendees ?? [],
    action_items: data.action_items ?? [],
    demo_status: data.demo_status ?? 'none',
    had_agenda: data.had_agenda ?? false,
    had_recap: data.had_recap ?? false,
    next_steps: data.next_steps ?? [],
    key_accounts_mentioned: data.key_accounts_mentioned ?? [],
    open_items: (data.open_items ?? []).map((item) => ({ ...item, status: 'open' })),
  };

  saveLedger(ledger);
  console.log(`[INFO] [update-state] Meeting ${data.transcript_id} recorded (demo_status: ${data.demo_status})`);
}

/**
 * Stores Claude's recommendation output for a pod in dsip-state.json.
 * @param {string} podId
 * @param {Array} recommendations - Array from recommendation prompt output
 */
export function setRecommendations(podId, recommendations) {
  const state = loadState();

  if (!state.pods[podId]) state.pods[podId] = {};
  state.pods[podId].recommendations = recommendations;
  state.pods[podId].recommendations_generated_at = new Date().toISOString();
  state.last_recommendation_week = getWeekLabel();

  saveState(state);
  console.log(`[INFO] [update-state] ${recommendations.length} recommendations saved for pod ${podId}`);
}

/**
 * Marks an open item as closed (fuzzy match on description).
 * @param {string} podId
 * @param {string} itemDescription - Partial or full description to match
 */
export function closeItem(podId, itemDescription) {
  const ledger = loadLedger();
  let closed = 0;

  for (const meeting of Object.values(ledger.meetings)) {
    if (meeting.pod_id !== podId) continue;
    for (const item of meeting.open_items ?? []) {
      if (item.status !== 'closed' && item.description.toLowerCase().includes(itemDescription.toLowerCase())) {
        item.status = 'closed';
        item.closed_at = new Date().toISOString();
        closed++;
      }
    }
  }

  if (closed === 0) {
    console.warn(`[WARN] [update-state] No open items matched "${itemDescription}" in pod ${podId}`);
  } else {
    saveLedger(ledger);
    console.log(`[INFO] [update-state] Closed ${closed} item(s) matching "${itemDescription}"`);
  }
}

// --- State I/O ---

function loadLedger() {
  if (!existsSync(LEDGER_PATH)) return { meetings: {} };
  return JSON.parse(readFileSync(LEDGER_PATH, 'utf8'));
}

function saveLedger(ledger) {
  atomicWrite(LEDGER_PATH, JSON.stringify(ledger, null, 2));
}

function loadState() {
  if (!existsSync(STATE_PATH)) return { pods: {}, last_ingest: null, last_recommendation_week: null };
  return JSON.parse(readFileSync(STATE_PATH, 'utf8'));
}

function saveState(state) {
  atomicWrite(STATE_PATH, JSON.stringify(state, null, 2));
}

function atomicWrite(targetPath, content) {
  const tmpPath = `${targetPath}.tmp`;
  writeFileSync(tmpPath, content, 'utf8');
  renameSync(tmpPath, targetPath);
}

function getWeekLabel() {
  return new Date().toISOString().slice(0, 10);
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [update-state] ${err.message}`);
    process.exit(1);
  });
}
