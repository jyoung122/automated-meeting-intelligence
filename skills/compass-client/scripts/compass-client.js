/**
 * compass-client.js
 *
 * CRM integration for DSIP pipeline. Currently a stub — see SKILL.md for the
 * configuration items needed from Jared before this can be implemented.
 *
 * Function signatures and return shapes are fully defined. Only the API calls
 * inside each function need to be filled in once Compass platform details arrive.
 *
 * Usage:
 *   import { getAccounts, createOpenItem, logDemoEvent } from './compass-client.js';
 */

const STUB_WARNING = '[WARN] [compass-client] Not yet implemented — see skills/compass-client/SKILL.md for required config from Jared';

// --- Accounts ---

/**
 * Returns accounts with last-touch dates for the recommendation engine.
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {string} [opts.lastTouchSince] ISO datetime — only return accounts touched since this date
 * @returns {Promise<Array<{account_id, account_name, last_touch_date, primary_contact, pipeline_stage}>>}
 */
export async function getAccounts({ apiKey, lastTouchSince }) {
  console.warn(STUB_WARNING);
  // TODO: Implement using Compass/CRM API
  // Example for Salesforce: SOQL query on Account object with LastActivityDate filter
  // Example for HubSpot: GET /crm/v3/objects/companies with lastmodifieddate filter
  return [];
}

/**
 * Updates the last-touch date on an account after a pod meeting.
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {string} opts.accountId
 * @param {string} opts.touchDate ISO datetime
 * @param {string} opts.meetingTitle
 * @returns {Promise<{success: true}>}
 */
export async function updateAccountLastTouch({ apiKey, accountId, touchDate, meetingTitle }) {
  console.warn(STUB_WARNING);
  // TODO: Implement — PATCH account record with last_touch_date and last_meeting fields
  return { success: false };
}

// --- Open Items ---

/**
 * Creates a new open item (task/follow-up) in Compass linked to an account.
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {string} opts.description
 * @param {string} opts.owner - Person responsible
 * @param {string} [opts.dueDate] ISO date (YYYY-MM-DD)
 * @param {string} [opts.accountId] CRM account ID to link against
 * @param {string} [opts.linkedMeetingTitle] Source meeting for context
 * @returns {Promise<{item_id: string, success: boolean}>}
 */
export async function createOpenItem({ apiKey, description, owner, dueDate, accountId, linkedMeetingTitle }) {
  console.warn(STUB_WARNING);
  // TODO: Implement
  // Example for Salesforce: POST /sobjects/Task with Subject, OwnerId, ActivityDate, WhatId (Account)
  // Example for HubSpot: POST /crm/v3/objects/tasks
  return { item_id: null, success: false };
}

/**
 * Returns open items assigned to pod members.
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {string[]} [opts.podMembers] Filter to items owned by these people
 * @param {string} [opts.status] 'open' | 'completed' | 'overdue' — defaults to 'open'
 * @returns {Promise<Array<{item_id, description, owner, due_date, status, account_name}>>}
 */
export async function getOpenItems({ apiKey, podMembers, status = 'open' }) {
  console.warn(STUB_WARNING);
  // TODO: Implement — query tasks/activities filtered by assignee and status
  return [];
}

// --- Demo Events ---

/**
 * Records a completed Fusion X demo event in Compass.
 * @param {object} opts
 * @param {string} opts.apiKey
 * @param {string} opts.accountId - CRM account ID where demo occurred
 * @param {string} [opts.contactId] - CRM contact ID for primary attendee
 * @param {string} opts.demoDate - ISO datetime of demo
 * @param {string} opts.repName - Sales rep who ran the demo
 * @param {string} [opts.notes] - Notes from the meeting extraction
 * @returns {Promise<{success: boolean}>}
 */
export async function logDemoEvent({ apiKey, accountId, contactId, demoDate, repName, notes }) {
  console.warn(STUB_WARNING);
  // TODO: Implement
  // Exact implementation depends on how Diamanti tracks demos in Compass:
  //   Option A (Salesforce): Create Event record with custom field Fusion_X_Demo__c = true
  //   Option B (custom field on Account): PATCH Account.Last_Demo_Date__c
  //   Option C (activity log): POST to activities/engagements endpoint
  return { success: false };
}
