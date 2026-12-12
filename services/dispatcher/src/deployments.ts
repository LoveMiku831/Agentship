import { validSha } from '../../../scripts/ticket.mjs';
import { github } from './adapters';
import { ApiError, minute } from './types';
import type { Env, Job } from './types';

function originOf(value?: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password &&
      url.pathname === '/' && !url.search && !url.hash ? url.origin : null;
  } catch {
    return null;
  }
}

export async function recordDeployment(env: Env, data: {
  sha: unknown; status: unknown; url: unknown; runId: string; runAttempt: number;
}) {
  const origin = originOf(env.AGENTSHIP_PAGES_URL);
  if (!origin) throw new ApiError('PAGES_CONFIG', 503);
  if (!validSha(data.sha) || (data.status !== 'DEPLOYED' && data.status !== 'DEPLOY_FAILED') ||
      typeof data.url !== 'string' || originOf(data.url) !== origin) {
    throw new ApiError('DEPLOYMENT_FORMAT', 400);
  }
  const event = `${data.runId}:${data.runAttempt}`;
  const result = await env.DB.prepare(`INSERT OR IGNORE INTO deployments (event_id, sha, status, url, run_id, run_attempt, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).bind(event, data.sha, data.status, origin, data.runId, data.runAttempt, Date.now()).run();
  if (result.meta.changes) return { accepted: true, duplicate: false };
  const stored = await env.DB.prepare(`SELECT sha, status FROM deployments WHERE event_id = ?`)
    .bind(event).first<{ sha: string; status: string }>();
  if (stored?.sha !== data.sha || stored?.status !== data.status) throw new ApiError('DEPLOYMENT_CONFLICT', 409);
  return { accepted: true, duplicate: true };
}

async function observedSha(origin: string) {
  const versionUrl = new URL('/version.json', origin);
  versionUrl.searchParams.set('check', String(Date.now()));
  const options = { redirect: 'manual', signal: AbortSignal.timeout(8_000) } as const;
  try {
    const res = await fetch(versionUrl, options);
    if (!res.ok) return null;
    const version = await res.json<{ sha?: string }>();
    if (!version.sha || !validSha(version.sha)) return null;
    return (await fetch(origin, options)).ok ? version.sha : null;
  } catch {
    return null;
  }
}

async function includes(env: Env, base: string, head: string) {
  if (base === head) return true;
  if (!validSha(base) || !validSha(head)) return false;
  const comparison = await (await github(env, `compare/${base}...${head}`)).json<{ status: string }>();
  return comparison.status === 'ahead' || comparison.status === 'identical';
}

export async function reconcileDeployments(env: Env) {
  const origin = originOf(env.AGENTSHIP_PAGES_URL);
  if (!origin) return;
  const now = Date.now();
  const { results } = await env.DB.prepare(`SELECT * FROM jobs WHERE status IN ('MERGED','DEPLOY_FAILED')
    AND merge_sha IS NOT NULL AND next_attempt_at <= ? ORDER BY next_attempt_at LIMIT 5`).bind(now).all<Job>();
  if (!results.length) return;

  // Verified site state also repairs a missing callback after a successful upload.
  const [live, failure] = await Promise.all([
    observedSha(origin),
    env.DB.prepare(`SELECT sha, status FROM deployments ORDER BY created_at DESC LIMIT 1`)
      .first<{ sha: string; status: string }>()
  ]);
  if (!live && failure?.status !== 'DEPLOY_FAILED') return;
  let head: string;
  try {
    const current = await (await github(env, 'git/ref/heads/main')).json<{ object: { sha: string } }>();
    head = current.object.sha;
  } catch {
    return;
  }
  const confirmed = live && await includes(env, live, head).catch(() => false) ? live : null;
  const failed = failure?.status === 'DEPLOY_FAILED' &&
    await includes(env, failure.sha, head).catch(() => false) ? failure.sha : null;
  for (const job of results) {
    if (!job.merge_sha) continue;
    const lease = await env.DB.prepare(`UPDATE jobs SET next_attempt_at = ? WHERE job_id = ? AND status = ?
      AND next_attempt_at <= ? RETURNING job_id`).bind(now + 5 * minute, job.job_id, job.status, now).first();
    if (!lease) continue;
    try {
      const deployed = confirmed && await includes(env, job.merge_sha, confirmed);
      const rejected = !deployed && failed && await includes(env, job.merge_sha, failed);
      if (!deployed && (!rejected || job.status === 'DEPLOY_FAILED')) continue;
      await env.DB.prepare(`UPDATE jobs SET status = ?, deployment_url = ?, error_code = ?, updated_at = ?,
        next_notify_at = 0, notify_attempts = 0 WHERE job_id = ? AND status = ?`)
        .bind(deployed ? 'DEPLOYED' : 'DEPLOY_FAILED', deployed ? origin : null,
          deployed ? null : 'PAGES_HEALTH_OR_UPLOAD', now, job.job_id, job.status).run();
    } catch {
      // Keep the last confirmed state when GitHub cannot confirm ancestry.
    }
  }
}
