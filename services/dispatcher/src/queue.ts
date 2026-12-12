import { normalizeTicket, policy, validSha } from '../../../scripts/ticket.mjs';
import { dispatch, getIssue, notifyLinear, readPull, readRun } from './adapters';
import type { Issue } from './adapters';
import { ApiError, minute } from './types';
import { reconcileDeployments } from './deployments';
import type { Env, Job, Ticket } from './types';

export const maxAttempts = 4;
const backoff = (attempt: number) => minute * 2 ** Math.min(attempt, 5);

export function linearTicket(env: Env, issue: Issue | null, jobId: string) {
  if (!env.LINEAR_TEAM_ID || !env.LINEAR_PROJECT_ID || !env.LINEAR_READY_STATE_ID || !env.LINEAR_READY_LABEL_ID) {
    throw new ApiError('LINEAR_CONFIG', 503);
  }
  const labels = new Set(issue?.labels.nodes.map(label => label.id));
  if (!issue || issue.archivedAt || issue.team?.id !== env.LINEAR_TEAM_ID || issue.project?.id !== env.LINEAR_PROJECT_ID ||
      issue.state?.id !== env.LINEAR_READY_STATE_ID || !labels.has(env.LINEAR_READY_LABEL_ID)) return null;
  const description = issue.description?.replaceAll('\r\n', '\n') ?? '';
  const sections = new Map<string, string>();
  for (const match of description.matchAll(/^##\s+(Goal|Scope|Acceptance|Constraints)[ \t]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/gmi)) {
    sections.set(match[1].toLowerCase(), match[2].trim());
  }
  const scope = sections.get('scope') ?? '';
  const textPaths = scope.match(/(?:[\w.-]+\/)+[\w./-]*/g);
  const explicitlyProduct = /MicroLearn/i.test(scope);
  if (!sections.get('goal') || !scope || !sections.get('acceptance') || (!textPaths && !explicitlyProduct)) {
    throw new ApiError('TICKET_CONTRACT', 422);
  }
  const complexity = env.LINEAR_COMPLEX_LABEL_ID && labels.has(env.LINEAR_COMPLEX_LABEL_ID) ? 'complex' :
    env.LINEAR_MEDIUM_LABEL_ID && labels.has(env.LINEAR_MEDIUM_LABEL_ID) ? 'medium' :
      env.LINEAR_SIMPLE_LABEL_ID && labels.has(env.LINEAR_SIMPLE_LABEL_ID) ? 'simple' : 'medium';
  try {
    return normalizeTicket({
      jobId, source: 'linear', issueId: issue.id, identifier: issue.identifier, title: issue.title,
      description, acceptance: sections.get('acceptance'), allowedScope: textPaths ?? policy.scope.directories, complexity
    });
  } catch {
    throw new ApiError('TICKET_CONTRACT', 422);
  }
}

export async function staleLinearReason(env: Env, job: Job) {
  if (job.source !== 'linear' || !job.issue_id) return null;
  let issue;
  try {
    issue = await getIssue(env, job.issue_id);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'LINEAR_HTTP_404') return 'LINEAR_NOT_READY';
    throw error;
  }
  let current;
  try {
    current = linearTicket(env, issue, job.job_id);
  } catch (error) {
    if (error instanceof ApiError && error.code === 'TICKET_CONTRACT') return 'LINEAR_REVISION_CHANGED';
    throw error;
  }
  if (!current) return 'LINEAR_NOT_READY';
  const original = JSON.parse(job.ticket_json) as Ticket;
  return current.revisionHash === job.revision_hash && current.complexity === original.complexity &&
    current.risk === original.risk ? null : 'LINEAR_REVISION_CHANGED';
}

export async function insertTicket(env: Env, ticket: Ticket, generation = 0) {
  const now = Date.now();
  const blocked = ticket.risk !== 'product' || !ticket.allowedScope.length;
  return env.DB.prepare(`INSERT INTO jobs
    (job_id, source, issue_id, revision_hash, retry_generation, ticket_json, status, error_code,
      next_attempt_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING *`)
    .bind(ticket.jobId, ticket.source, ticket.issueId, ticket.revisionHash, generation, JSON.stringify(ticket),
      blocked ? 'NEEDS_REVIEW' : 'QUEUED', blocked ? 'SENSITIVE_SCOPE' : null, now, now, now).first<Job>();
}

async function processDeliveries(env: Env) {
  for (let index = 0; index < 4; index++) {
    const now = Date.now();
    const row = await env.DB.prepare(`UPDATE deliveries SET attempts = attempts + 1, next_attempt_at = ?
      WHERE delivery_id = (SELECT delivery_id FROM deliveries WHERE status = 'PENDING' AND next_attempt_at <= ?
        ORDER BY received_at LIMIT 1) RETURNING delivery_id, issue_id, attempts`)
      .bind(now + minute, now).first<{ delivery_id: string; issue_id: string; attempts: number }>();
    if (!row) return;
    let status = 'PROCESSED';
    let next = now;
    let contractIssue: Issue | null = null;
    try {
      contractIssue = await getIssue(env, row.issue_id);
      const id = `linear-${crypto.randomUUID()}`;
      const ticket = linearTicket(env, contractIssue, id);
      if (ticket) await insertTicket(env, ticket);
      else status = 'IGNORED';
    } catch (error) {
      if (error instanceof ApiError && error.code === 'TICKET_CONTRACT' && contractIssue) {
        const issue = contractIssue;
        const review = normalizeTicket({
          jobId: `linear-${crypto.randomUUID()}`, source: 'linear', issueId: issue.id, identifier: issue.identifier,
          title: issue.title.slice(0, 180), description: (issue.description || issue.title).slice(0, 6000),
          acceptance: ['Provide valid Goal, Scope and Acceptance sections.'], allowedScope: ['invalid-scope']
        });
        await insertTicket(env, review);
      } else {
        const retry = !(error instanceof ApiError) || error.temporary;
        status = retry && row.attempts < maxAttempts ? 'PENDING' : 'FAILED';
        next = now + backoff(row.attempts);
      }
    }
    // A later lease owner may already have retried this delivery.
    await env.DB.prepare(`UPDATE deliveries SET status = ?, next_attempt_at = ? WHERE delivery_id = ? AND attempts = ?`)
      .bind(status, next, row.delivery_id, row.attempts).run();
  }
}

async function dueDispatch(env: Env) {
  const now = Date.now();
  const active = await env.DB.prepare(`SELECT * FROM jobs WHERE status = 'DISPATCHING'`).first<Job>();
  if (active) {
    if (active.next_attempt_at > now) return;
    try {
      const run = await readRun(env, active);
      if (run && run.status !== 'completed') {
        await env.DB.prepare(`UPDATE jobs SET run_id = ?, next_attempt_at = ? WHERE job_id = ? AND status = 'DISPATCHING'`)
          .bind(String(run.id), now + 3 * minute, active.job_id).run();
        return;
      }
      if (run || active.dispatch_attempts >= maxAttempts) {
        await env.DB.prepare(`UPDATE jobs SET status = ?, error_code = ?, updated_at = ?, next_notify_at = 0
          WHERE job_id = ? AND status = 'DISPATCHING'`)
          .bind(run?.conclusion === 'cancelled' ? 'CANCELED' : 'FAILED', run ? 'RUN_NOT_CLAIMED' : 'DISPATCH_EXHAUSTED',
            now, active.job_id).run();
        return;
      }
    } catch {
      // An unconfirmed dispatch must never release a potentially active paid run.
      await env.DB.prepare(`UPDATE jobs SET next_attempt_at = ? WHERE job_id = ? AND status = 'DISPATCHING'`)
        .bind(now + 5 * minute, active.job_id).run();
      return;
    }
  }
  const job = active
    ? await env.DB.prepare(`UPDATE jobs SET dispatch_attempts = dispatch_attempts + 1, next_attempt_at = ?, updated_at = ?
          WHERE job_id = ? AND status = 'DISPATCHING' AND next_attempt_at <= ? RETURNING *`)
        .bind(now + 5 * minute, now, active.job_id, now).first<Job>()
    : await env.DB.prepare(`UPDATE jobs SET status = 'DISPATCHING', dispatch_attempts = 1, next_attempt_at = ?, updated_at = ?
        WHERE job_id = (
          SELECT q.job_id FROM jobs q WHERE q.status = 'QUEUED' AND q.source = 'linear' AND q.next_attempt_at <= ?
            AND NOT EXISTS (SELECT 1 FROM jobs WHERE status IN ('DISPATCHING', 'RUNNING'))
            AND NOT EXISTS (SELECT 1 FROM jobs older WHERE older.issue_id = q.issue_id AND older.status = 'PR_OPEN')
          ORDER BY q.created_at, q.job_id LIMIT 1) RETURNING *`)
        .bind(now + 5 * minute, now, now).first<Job>();
  if (!job) return;
  try {
    const stale = await staleLinearReason(env, job);
    if (stale) {
      await env.DB.prepare(`UPDATE jobs SET status = 'CANCELED', error_code = ?, updated_at = ?, next_notify_at = 0
        WHERE job_id = ? AND status = 'DISPATCHING' AND dispatch_attempts = ?`)
        .bind(stale, now, job.job_id, job.dispatch_attempts).run();
      return;
    }
    const response = await dispatch(env, job.job_id);
    const details = response.status === 200 ? await response.json<{ workflow_run_id?: number }>() : null;
    if (Number.isSafeInteger(details?.workflow_run_id)) {
      await env.DB.prepare(`UPDATE jobs SET run_id = ? WHERE job_id = ? AND status = 'DISPATCHING'`)
        .bind(String(details?.workflow_run_id), job.job_id).run();
    }
  } catch (error) {
    const times = Math.min(job.dispatch_attempts, 5);
    if (error instanceof ApiError && !error.temporary) {
      await env.DB.prepare(`UPDATE jobs SET status = 'FAILED', error_code = ?, updated_at = ?, next_notify_at = 0
        WHERE job_id = ? AND status = 'DISPATCHING' AND dispatch_attempts = ?`)
        .bind(error.code, now, job.job_id, job.dispatch_attempts).run();
    } else {
      await env.DB.prepare(`UPDATE jobs SET next_attempt_at = ? WHERE job_id = ? AND status = 'DISPATCHING' AND dispatch_attempts = ?`)
        .bind(now + backoff(times), job.job_id, job.dispatch_attempts).run();
    }
  }
}

export async function reconcile(env: Env) {
  const now = Date.now();
  const { results } = await env.DB.prepare(`SELECT * FROM jobs
    WHERE status IN ('RUNNING', 'PR_OPEN') AND next_attempt_at <= ? ORDER BY next_attempt_at LIMIT 8`)
    .bind(now).all<Job>();
  for (const job of results) {
    const lease = await env.DB.prepare(`UPDATE jobs SET next_attempt_at = ?
      WHERE job_id = ? AND status = ? AND next_attempt_at <= ? RETURNING job_id`)
      .bind(now + 5 * minute, job.job_id, job.status, now).first();
    if (!lease) continue;
    try {
      if (job.status === 'RUNNING') {
        const run = await readRun(env, job);
        if (!run || run.status !== 'completed') continue;
      }
      const pr = await readPull(env, job);
      if (!pr && job.status === 'PR_OPEN') continue;
      const merged = pr?.merged_at && validSha(pr.merge_commit_sha);
      const status = merged ? 'MERGED' : pr ? (pr.state === 'closed' ? 'CANCELED' : 'PR_OPEN') :
        (await readRun(env, job))?.conclusion === 'cancelled' ? 'CANCELED' : 'FAILED';
      if (status === job.status) continue;
      await env.DB.prepare(`UPDATE jobs SET status = ?, pr_number = ?, pr_url = ?, merge_sha = ?, error_code = ?,
        run_finished_at = COALESCE(run_finished_at, ?), updated_at = ?, next_attempt_at = ?,
        next_notify_at = 0, notify_attempts = 0 WHERE job_id = ? AND status = ?`)
        .bind(status, pr?.number ?? null,
          pr ? `https://github.com/${env.GITHUB_REPOSITORY}/pull/${pr.number}` : null,
          merged ? pr?.merge_commit_sha : null, status === 'FAILED' ? 'MISSING_RESULT' : null,
          now, now, status === 'MERGED' ? now : now + 5 * minute, job.job_id, job.status).run();
    } catch {
      // The lease defers retry without losing the last confirmed state.
    }
  }
}

async function sendNotifications(env: Env) {
  const now = Date.now();
  const { results } = await env.DB.prepare(`SELECT * FROM jobs WHERE issue_id IS NOT NULL
    AND status NOT IN ('QUEUED','DISPATCHING','RUNNING') AND status IS NOT notified_status
    AND next_notify_at <= ? AND notify_attempts < ? ORDER BY next_notify_at LIMIT 6`)
    .bind(now, maxAttempts).all<Job>();
  for (const job of results) {
    const lease = await env.DB.prepare(`UPDATE jobs SET next_notify_at = ?, notify_attempts = notify_attempts + 1
      WHERE job_id = ? AND status = ? AND next_notify_at <= ? AND status IS NOT notified_status RETURNING job_id`)
      .bind(now + backoff(job.notify_attempts + 1), job.job_id, job.status, now).first();
    if (!lease) continue;
    try {
      await notifyLinear(env, job);
      await env.DB.prepare(`UPDATE jobs SET notified_status = ? WHERE job_id = ? AND status = ?`)
        .bind(job.status, job.job_id, job.status).run();
    } catch {
      // The due timestamp and marker make temporary failures safely retryable.
    }
  }
}

export async function tick(env: Env) {
  await processDeliveries(env);
  await reconcile(env);
  await dueDispatch(env);
  await reconcileDeployments(env);
  await sendNotifications(env);
}
