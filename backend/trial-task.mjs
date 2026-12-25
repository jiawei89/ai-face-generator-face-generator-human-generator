// backend/trial-task.mjs — server-only trial_task settlement.
//
// One row per logical job in shipsite_events, written only when the Worker
// already holds reliable server evidence that the job settled (a server
// transition it made itself). Browsers are refused: "trial_task" is in
// backend/api.mjs's SERVER_ONLY_EVENTS, so POST /api/_site/events answers
// 400 for it and stores nothing. Never call settleTrialTask from a handler
// that takes the job's facts from the request body — a browser-reported
// task_complete is not server evidence, so this site's on-device generator
// jobs are NOT settled here; they keep their existing completion reporting
// (task_complete / task_error / export from the measurement kit).
//
// The row carries no personal data (sid stays null) and nothing unknown is
// guessed: any field the caller cannot prove from server evidence is stored
// as null. Probe, sample and test jobs (the kit's probe flag, QA fixtures)
// and the owner's own runs are skipped, so none reach the measurement.

const EVENT_NAME = "trial_task";
const HEX = [...Array(256)].map((_, b) => b.toString(16).padStart(2, "0"));
// QA probes, kit fixtures, samples and the owner's own runs never reach the
// measurement: a source value from that family, or a job id prefixed with one
// of its markers (anchored, so an innocent id like "job_latest" is safe).
const EXCLUDED_SOURCE_RE = /^(probe|probes|sample|samples|test|tests|qa|owner|internal|fixture|fixtures|bench)([-_].*)?$/i;
const EXCLUDED_ID_RE = /^(probe|sample|test|qa|owner|fixture|bench)[-_]/i;

// This measurement is defined for one fixed project only: settle only when
// the project var equals it (the var wrangler.toml declares for this site).
// No fallback literal, no other site's project, never the empty string.
const FIXED_PROJECT = "prj_de051e6d-f13";
function projectId(env) {
  const id = String(env?.SHIPSITE_PROJECT_ID ?? "");
  return id === FIXED_PROJECT ? id : null;
}

function isIso(value) {
  return typeof value === "string" && value.length <= 40 &&
    !Number.isNaN(Date.parse(value));
}

// access: only what the entitlement reserved at settlement actually grants,
// packs included. Not inferred from a lane, page copy, a price or the
// account's plan — the caller passes the reservation it verified.
const ACCESS = new Set(["free", "paid"]);

function cleanProps(job) {
  const props = {
    access: ACCESS.has(job.access) ? job.access : null,
    // ok only for a usable delivery; everything else is an error. No
    // delivery evidence means null, never a guessed "ok".
    outcome: job.deliveredUsable === true ? "ok" : (job.deliveredUsable === false ? "error" : null),
    // Actual total cost in USD millionths, retries included. No measured
    // spend (this site's device jobs spend nothing server-side) means null.
    cost_micros: Number.isSafeInteger(job.costMicros) && job.costMicros >= 0 ? job.costMicros : null,
    // The free allowance the policy actually enforces per 30 days. The site
    // enforces no server-side free count, so nothing writes a number here.
    allowance: Number.isSafeInteger(job.allowance) && job.allowance >= 0 ? job.allowance : null,
    // 1 only once per account that reached the enforced allowance, else 0;
    // meaningless without one, so null there.
    hit: job.hit === 1 || job.hit === 0 ? job.hit : null,
    // An ISO instant only from the start of continuous complete measurement
    // under this policy; before such measurement exists it stays null.
    covered_from: isIso(job.coveredFrom) ? job.coveredFrom : null,
  };
  return props;
}

/**
 * Settle one logical job as a server-only trial_task row. Idempotent: the
 * same stableJobId settles once, retries and replays are no-ops.
 *
 * job: {
 *   stableJobId     string   required — opaque, stable across retries of one job
 *   settled         boolean  required true — reliable server evidence exists
 *   probe|sample|test        any truthy value skips the job entirely
 *   access          "free"|"paid"|undefined
 *   deliveredUsable boolean|undefined — true only for a usable delivery
 *   costMicros      integer|undefined
 *   allowance       integer|undefined
 *   hit             0|1|undefined
 *   coveredFrom     ISO string|undefined
 *   occurredAt      ISO string|undefined — the settlement instant
 *   path            string|undefined — the job's page path, validated
 * }
 * Returns { written: true, id } | { written: false, duplicate: true, id }
 * | { written: false, skipped: reason } | { written: false, error: reason }.
 */
export async function settleTrialTask(env, job = {}) {
  if (job.probe || job.sample || job.test || job.qa || job.owner || job.isOwner) {
    return { written: false, skipped: "probe_sample_test_or_owner" };
  }
  const stableJobId = typeof job.stableJobId === "string" ? job.stableJobId : "";
  if (
    EXCLUDED_SOURCE_RE.test(String(job.source ?? "")) ||
    EXCLUDED_ID_RE.test(stableJobId)
  ) {
    return { written: false, skipped: "probe_sample_test_or_owner" };
  }
  if (!env?.DB) return { written: false, error: "storage_unavailable" };
  const project = projectId(env);
  if (!project) return { written: false, error: "project_unconfigured" };
  if (!stableJobId || stableJobId.length > 128) return { written: false, skipped: "no_stable_job_id" };
  if (job.settled !== true) return { written: false, skipped: "no_server_evidence" };

  // evs_ + the first 16 lowercase hex of SHA-256 over the UTF-8 JSON array
  // ["trial_task", projectId, stableJobId] — dedupes every retry and replay.
  const material = new TextEncoder().encode(JSON.stringify([EVENT_NAME, project, stableJobId]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", material));
  // Array.from, not Uint8Array.map: a typed array's map coerces each hex
  // string back to a number and silently drops leading zeros.
  const id = "evs_" + Array.from(digest.slice(0, 8), (b) => HEX[b]).join("");

  const occurredAt = isIso(job.occurredAt) ? job.occurredAt : new Date().toISOString();
  const path = typeof job.path === "string" && job.path.startsWith("/") && !job.path.startsWith("//")
    ? job.path.slice(0, 256)
    : null;
  const props = JSON.stringify(cleanProps(job));
  try {
    // .run() is the Promise (prepare(...).bind(...) is not; see memory).
    const result = await env.DB
      .prepare(`INSERT OR IGNORE INTO shipsite_events (id, name, path, props, occurred_at, sid) VALUES (?, ?, ?, ?, ?, NULL)`)
      .bind(id, EVENT_NAME, path, props, occurredAt)
      .run();
    const written = (result?.meta?.changes ?? 0) > 0;
    return written ? { written: true, id } : { written: false, duplicate: true, id };
  } catch {
    return { written: false, error: "storage_unavailable" };
  }
}
