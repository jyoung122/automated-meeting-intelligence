/**
 * run-pipeline.js
 *
 * DSIP pipeline orchestrator. Handles the deterministic phases (ingest, track, digest,
 * get-pod-context). Extraction and recommendation phases are handled by Claude Code
 * reading SKILL.md — this script manages state and API calls.
 *
 * Usage:
 *   node scripts/run-pipeline.js --phase ingest
 *   node scripts/run-pipeline.js --phase track
 *   node scripts/run-pipeline.js --phase digest
 *   node scripts/run-pipeline.js --phase get-pod-context --pod pod-001
 *   node scripts/run-pipeline.js --phase all --dry-run
 *
 * Dependencies:
 *   - config/dsip-config.json
 *   - config/dsip-ledger.json
 *   - config/dsip-state.json
 *   - skills/fireflies-client/scripts/list-transcripts.js (ingest)
 *   - skills/outlook-email/scripts/send-email.js (digest)
 */

import { parseArgs } from 'node:util';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';

const __dirname = dirname(fileURLToPath(import.meta.url));

const ROOT = resolve(__dirname, '../../..');
const CONFIG_PATH = join(ROOT, 'config/dsip-config.json');
const LEDGER_PATH = join(ROOT, 'config/dsip-ledger.json');
const STATE_PATH = join(ROOT, 'config/dsip-state.json');

// --- Main ---

async function main() {
  const { values } = parseArgs({
    options: {
      phase: { type: 'string' },
      pod: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
    },
    strict: true,
  });

  if (!values.phase) {
    console.error('[ERROR] [dsip-pipeline] --phase is required (ingest|track|digest|get-pod-context|all)');
    process.exit(1);
  }

  const dryRun = values['dry-run'];
  if (dryRun) console.log('[INFO] [dsip-pipeline] DRY RUN — no emails will be sent, no state written');

  switch (values.phase) {
    case 'ingest':
      await runIngest(dryRun);
      break;
    case 'track':
      await runTrack(dryRun);
      break;
    case 'digest':
      await runDigest(dryRun, values.pod);
      break;
    case 'get-pod-context':
      if (!values.pod) {
        console.error('[ERROR] [dsip-pipeline] --pod is required for get-pod-context');
        process.exit(1);
      }
      await getPodContext(values.pod);
      break;
    case 'all':
      await runIngest(dryRun);
      await runTrack(dryRun);
      break;
    default:
      console.error(`[ERROR] [dsip-pipeline] Unknown phase: ${values.phase}`);
      process.exit(1);
  }
}

// --- Phase 1: Ingest ---

/** Polls Fireflies for each rep and adds new transcripts to the ledger. */
async function runIngest(dryRun) {
  console.log('[INFO] [dsip-pipeline] Phase 1: Ingest — polling Fireflies');

  const config = loadConfig();
  const ledger = loadLedger();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(); // last 24h

  let totalNew = 0;
  const newTranscripts = [];

  for (const pod of config.pods) {
    for (const member of pod.members) {
      if (!member.fireflies_api_key || member.active === false) continue;

      try {
        console.log(`[INFO] [dsip-pipeline] [${pod.pod_id}] Polling Fireflies for ${member.name}`);

        const result = execSync(
          `node ${join(ROOT, 'skills/fireflies-client/scripts/list-transcripts.js')} --key "${member.fireflies_api_key}" --limit 20 --since "${since}"`,
          { encoding: 'utf8' }
        );

        const transcripts = JSON.parse(result);
        const minDuration = config.system?.min_meeting_duration_sec ?? 120;
        const skipInternal = config.system?.skip_internal_only ?? true;

        for (const t of transcripts) {
          // Skip already-processed transcripts
          if (ledger.meetings[t.id]) continue;

          // Skip meetings shorter than threshold
          if (t.duration < minDuration) {
            console.log(`[INFO] [dsip-pipeline] [${pod.pod_id}] Skipping short meeting: ${t.title} (${t.duration}s)`);
            continue;
          }

          // Skip internal-only meetings (all attendees have same domain as organiser)
          if (skipInternal && isInternalOnly(t, member.email)) {
            console.log(`[INFO] [dsip-pipeline] [${pod.pod_id}] Skipping internal meeting: ${t.title}`);
            continue;
          }

          newTranscripts.push({
            transcript_id: t.id,
            pod_id: pod.pod_id,
            rep_email: member.email,
            fireflies_api_key: member.fireflies_api_key,
            title: t.title,
            date: t.date,
            duration: t.duration,
          });

          if (!dryRun) {
            ledger.meetings[t.id] = {
              transcript_id: t.id,
              pod_id: pod.pod_id,
              rep_email: member.email,
              title: t.title,
              date: t.date,
              status: 'pending_extract',
              ingested_at: new Date().toISOString(),
            };
          }

          totalNew++;
        }
      } catch (err) {
        if (err.message?.includes('authentication_error')) {
          console.error(`[ERROR] [dsip-pipeline] [${pod.pod_id}] Fireflies auth error for ${member.name} — mark api key invalid`);
        } else {
          console.error(`[ERROR] [dsip-pipeline] [${pod.pod_id}] Failed to poll ${member.name}: ${err.message}`);
        }
        // Per-rep isolation — continue to next rep
      }
    }
  }

  if (!dryRun) saveLedger(ledger);

  console.log(`[INFO] [dsip-pipeline] Ingest complete: ${totalNew} new transcripts queued`);

  // Output new transcripts as JSON for Claude Code to pick up for Phase 2 extraction
  console.log('\n--- NEW TRANSCRIPTS FOR EXTRACTION ---');
  console.log(JSON.stringify(newTranscripts, null, 2));
}

// --- Phase 3: Track ---

/** Aggregates per-pod metrics from the ledger and updates dsip-state.json. */
async function runTrack(dryRun) {
  console.log('[INFO] [dsip-pipeline] Phase 3: Track — updating pod metrics');

  const config = loadConfig();
  const ledger = loadLedger();
  const state = loadState();

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  for (const pod of config.pods) {
    const podMeetings = Object.values(ledger.meetings).filter(
      (m) => m.pod_id === pod.pod_id && m.status === 'extracted'
    );

    // Demo count for current month
    const demosThisMonth = podMeetings.filter(
      (m) => m.demo_status === 'completed' && m.date >= monthStart
    ).length;

    // Open items across all meetings
    const allOpenItems = podMeetings.flatMap((m) => m.open_items ?? []);
    const overdueItems = allOpenItems.filter((item) => {
      if (!item.due_date) return false;
      return new Date(item.due_date) < now;
    });

    // Meeting quality (last 30 days)
    const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
    const recentMeetings = podMeetings.filter((m) => m.date >= thirtyDaysAgo);
    const withAgenda = recentMeetings.filter((m) => m.had_agenda).length;
    const withRecap = recentMeetings.filter((m) => m.had_recap).length;

    state.pods[pod.pod_id] = {
      ...(state.pods[pod.pod_id] ?? {}),
      pod_name: pod.pod_name,
      demo_count_mtd: demosThisMonth,
      demo_target: config.system?.demo_target_monthly ?? 75,
      open_items_total: allOpenItems.length,
      open_items_overdue: overdueItems.length,
      compliance_agenda_pct: recentMeetings.length
        ? Math.round((withAgenda / recentMeetings.length) * 100)
        : 0,
      compliance_recap_pct: recentMeetings.length
        ? Math.round((withRecap / recentMeetings.length) * 100)
        : 0,
      last_tracked_at: now.toISOString(),
    };

    console.log(
      `[INFO] [dsip-pipeline] [${pod.pod_id}] Demos MTD: ${demosThisMonth}/${config.system?.demo_target_monthly ?? 75}, ` +
      `Open items: ${allOpenItems.length} (${overdueItems.length} overdue)`
    );
  }

  if (!dryRun) saveState(state);
  console.log('[INFO] [dsip-pipeline] Track complete');
}

// --- Phase 5: Digest ---

/** Sends digest emails to pod leads and manager rollup. */
async function runDigest(dryRun, podFilter) {
  console.log('[INFO] [dsip-pipeline] Phase 5: Digest — sending pod emails');

  const config = loadConfig();
  const state = loadState();

  const podsToSend = podFilter
    ? config.pods.filter((p) => p.pod_id === podFilter)
    : config.pods;

  for (const pod of podsToSend) {
    if (!pod.lead_email) {
      console.warn(`[WARN] [dsip-pipeline] [${pod.pod_id}] No lead_email configured — skipping digest`);
      continue;
    }

    const podState = state.pods[pod.pod_id];
    if (!podState) {
      console.warn(`[WARN] [dsip-pipeline] [${pod.pod_id}] No state found — run track first`);
      continue;
    }

    const body = formatPodDigest(pod, podState);
    const subject = `☀️ ${pod.pod_name} Weekly — ${formatWeekLabel()}`;

    if (dryRun) {
      console.log(`[DRY RUN] Would send to ${pod.lead_email}:\nSubject: ${subject}\n${body}\n`);
      continue;
    }

    try {
      // Write body to temp file and call send-email.js
      const bodyPath = join(tmpdir(), `dsip-digest-${randomUUID()}.txt`);
      writeFileSync(bodyPath, body, 'utf8');

      execSync(
        `node ${join(ROOT, 'skills/outlook-email/scripts/send-email.js')} ` +
        `--to "${pod.lead_email}" --subject "${subject.replace(/"/g, '\\"')}" --body "$(cat ${bodyPath})"`,
        { stdio: 'pipe', shell: true }
      );

      console.log(`[INFO] [dsip-pipeline] [${pod.pod_id}] Digest sent to ${pod.lead_email}`);
    } catch (err) {
      console.error(`[ERROR] [dsip-pipeline] [${pod.pod_id}] Failed to send digest: ${err.message}`);
    }
  }

  // Manager rollup
  if (!podFilter && config.system?.manager_email) {
    const rollupBody = formatManagerRollup(config.pods, state);
    const rollupSubject = `📊 DSIP Weekly Rollup — ${formatWeekLabel()}`;

    if (dryRun) {
      console.log(`[DRY RUN] Manager rollup to ${config.system.manager_email}:\n${rollupBody}`);
    } else {
      try {
        const bodyPath = join(tmpdir(), `dsip-rollup-${randomUUID()}.txt`);
        writeFileSync(bodyPath, rollupBody, 'utf8');

        execSync(
          `node ${join(ROOT, 'skills/outlook-email/scripts/send-email.js')} ` +
          `--to "${config.system.manager_email}" --subject "${rollupSubject.replace(/"/g, '\\"')}" --body "$(cat ${bodyPath})"`,
          { stdio: 'pipe', shell: true }
        );

        console.log(`[INFO] [dsip-pipeline] Manager rollup sent to ${config.system.manager_email}`);
      } catch (err) {
        console.error(`[ERROR] [dsip-pipeline] Failed to send manager rollup: ${err.message}`);
      }
    }
  }

  console.log('[INFO] [dsip-pipeline] Digest complete');
}

// --- Get Pod Context (for recommendation phase) ---

/** Outputs structured pod context JSON for Claude Code to use in recommendations. */
async function getPodContext(podId) {
  const config = loadConfig();
  const ledger = loadLedger();
  const state = loadState();

  const pod = config.pods.find((p) => p.pod_id === podId);
  if (!pod) {
    console.error(`[ERROR] [dsip-pipeline] Pod not found: ${podId}`);
    process.exit(1);
  }

  const now = new Date();
  const thirtyDaysAgo = new Date(now - 30 * 24 * 60 * 60 * 1000).toISOString();
  const podMeetings = Object.values(ledger.meetings).filter(
    (m) => m.pod_id === podId && m.status === 'extracted'
  );

  // Account activity from extracted meetings
  const accountActivity = buildAccountActivity(podMeetings, thirtyDaysAgo);

  // Open items from extracted meetings
  const openItems = podMeetings
    .flatMap((m) => (m.open_items ?? []).map((item) => ({
      ...item,
      from_meeting: m.title,
      meeting_date: m.date,
      days_overdue: item.due_date
        ? Math.max(0, Math.floor((now - new Date(item.due_date)) / (1000 * 60 * 60 * 24)))
        : null,
    })))
    .filter((item) => item.status !== 'closed');

  // Recent meetings (last 14 days)
  const twoWeeksAgo = new Date(now - 14 * 24 * 60 * 60 * 1000).toISOString();
  const recentMeetings = podMeetings
    .filter((m) => m.date >= twoWeeksAgo)
    .map((m) => ({
      title: m.title,
      date: m.date,
      demo_status: m.demo_status,
      action_items_count: (m.action_items ?? []).length,
      attendees: m.attendees ?? [],
    }));

  const podState = state.pods[podId] ?? {};
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();
  const daysRemaining = daysInMonth - dayOfMonth;

  const context = {
    pod_id: podId,
    pod_name: pod.pod_name,
    members: pod.members.map((m) => m.name),
    demo_count_mtd: podState.demo_count_mtd ?? 0,
    demo_target: config.system?.demo_target_monthly ?? 75,
    days_remaining_in_month: daysRemaining,
    accounts: accountActivity,
    open_items: openItems,
    recent_meetings: recentMeetings,
  };

  console.log(JSON.stringify(context, null, 2));
}

// --- Helpers ---

/** Builds a map of account activity from extracted meetings. */
function buildAccountActivity(meetings, since) {
  const accounts = {};
  for (const m of meetings) {
    if (m.date < since) continue;
    for (const account of m.key_accounts_mentioned ?? []) {
      if (!accounts[account]) {
        accounts[account] = {
          account_name: account,
          last_touch_date: m.date,
          last_meeting_title: m.title,
          has_open_demo_request: false,
        };
      } else if (m.date > accounts[account].last_touch_date) {
        accounts[account].last_touch_date = m.date;
        accounts[account].last_meeting_title = m.title;
      }
      if (m.demo_status === 'requested') {
        accounts[account].has_open_demo_request = true;
      }
    }
  }
  return Object.values(accounts);
}

/** Returns true if all external attendees share the organiser's domain (internal meeting). */
function isInternalOnly(transcript, repEmail) {
  const repDomain = repEmail.split('@')[1];
  const attendees = transcript.meeting_attendees ?? [];
  if (attendees.length <= 1) return true;
  return attendees.every((a) => !a.email || a.email.endsWith(`@${repDomain}`));
}

/** Formats a plain-text pod digest email body. */
function formatPodDigest(pod, podState) {
  const { demo_count_mtd, demo_target, open_items_overdue, compliance_agenda_pct, compliance_recap_pct } = podState;
  const recommendations = podState.recommendations ?? [];
  const pct = Math.round((demo_count_mtd / demo_target) * 100);

  const recLines = recommendations
    .slice(0, 5)
    .map((r, i) => `${i + 1}. ${r.action}\n   Account: ${r.account}  →  ${r.owner}\n   ${r.reason}`)
    .join('\n\n');

  return [
    `☀️ ${pod.pod_name} — Week of ${formatWeekLabel()}`,
    '',
    '━━━ Demo Progress ━━━━━━━━━━━━━━━━━',
    `Target:   ${demo_target} demos/month`,
    `MTD:      ${demo_count_mtd} completed  (${pct}%)`,
    `Needed:   ${Math.max(0, demo_target - demo_count_mtd)} more this month`,
    '',
    '━━━ This Week\'s Priorities ━━━━━━━',
    recLines || '  No recommendations yet — run recommend phase first.',
    '',
    '━━━ Open Items at Risk ━━━━━━━━━━━',
    open_items_overdue > 0
      ? `⚠️  ${open_items_overdue} overdue item(s) — check with pod members`
      : '  None — good job!',
    '',
    '━━━ Meeting Quality ━━━━━━━━━━━━━━',
    `Agendas:  ${compliance_agenda_pct ?? 0}%   Recaps:  ${compliance_recap_pct ?? 0}%`,
    '',
    '— DSIP',
  ].join('\n');
}

/** Formats the manager weekly rollup email body. */
function formatManagerRollup(pods, state) {
  const lines = [
    `📊 DSIP Weekly Rollup — ${formatWeekLabel()}`,
    '',
    '━━━ Pod Performance ━━━━━━━━━━━━━━',
  ];

  let totalDemos = 0;
  for (const pod of pods) {
    const s = state.pods[pod.pod_id];
    if (!s) continue;
    const pct = Math.round((s.demo_count_mtd / s.demo_target) * 100);
    lines.push(`${pod.pod_name}: ${s.demo_count_mtd}/${s.demo_target} demos (${pct}%),  ${s.open_items_overdue ?? 0} overdue items`);
    totalDemos += s.demo_count_mtd;
  }

  const target = state.pods[pods[0]?.pod_id]?.demo_target ?? 75;
  lines.push('');
  lines.push(`Total across all pods: ${totalDemos} demos`);
  lines.push('');
  lines.push('— DSIP');

  return lines.join('\n');
}

/** Returns a human-readable week label like "April 14, 2026". */
function formatWeekLabel() {
  return new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

// --- State I/O ---

function loadConfig() {
  if (!existsSync(CONFIG_PATH)) {
    throw new Error(`Config not found: ${CONFIG_PATH} — copy dsip-config.example.json to dsip-config.json`);
  }
  return JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
}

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

/** Writes content to a temp file then renames to target — avoids partial writes on crash. */
function atomicWrite(targetPath, content) {
  const tmpPath = `${targetPath}.tmp`;
  writeFileSync(tmpPath, content, 'utf8');
  renameSync(tmpPath, targetPath);
}

// --- Execute when run directly ---
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`[ERROR] [dsip-pipeline] ${err.message}`);
    process.exit(1);
  });
}
