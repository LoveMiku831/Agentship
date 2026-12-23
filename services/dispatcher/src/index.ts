import { createHash, timingSafeEqual } from 'node:crypto';
import { normalizeTicket, validJobId, validSha } from '../../../scripts/ticket.mjs';
import { insertTicket, tick } from './queue';
import { budgetSummary, recordStage } from './budget';
import { recordDeployment } from './deployments';
import { ApiError, minute } from './types';
import type { Env, Job, Ticket } from './types';

const jobResult = new Set(['PR_OPEN', 'FAILED', 'BLOCKED_BUDGET', 'NEEDS_REVIEW', 'CANCELED', 'NO_CHANGE']);
const retryable = new Set(['FAILED', 'BLOCKED_BUDGET', 'CANCELED', 'NO_CHANGE']);
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const keyHash = (value: string) => createHash('sha256').update(value).digest();

async function rawBody(request: Request, limit: number) {
  if (Number(request.headers.get('content-length')) > limit || !request.body) throw new ApiError('BODY_SIZE', 413);
  const reader = request.body.getReader();
  const buffer = new Uint8Array(limit);
  let size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size + chunk.value.length > limit) {
        await reader.cancel();
        throw new ApiError('BODY_SIZE', 413);
      }
      buffer.set(chunk.value, size);
      size += chunk.value.length;
    }
  } finally {
    reader.releaseLock();
  }
  return buffer.slice(0, size);
}

function parseBody(raw: Uint8Array) {
  try {
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(raw));
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Expected object');
    return value;
  } catch {
    throw new ApiError('INVALID_JSON', 400);
  }
}

async function webhook(request: Request, env: Env, ctx: ExecutionContext) {
  if (!env.LINEAR_WEBHOOK_SECRET) throw new ApiError('WEBHOOK_CONFIG', 503);
  const signature = request.headers.get('linear-signature') ?? '';
  if (!/^[a-f0-9]{64}$/i.test(signature)) throw new ApiError('SIGNATURE', 401);
  const raw = await rawBody(request, 48_000);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.LINEAR_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const bytes = Uint8Array.from(signature.match(/../g) ?? [], part => Number.parseInt(part, 16));
  if (!await crypto.subtle.verify('HMAC', key, bytes, raw)) throw new ApiError('SIGNATURE', 401);
  const event = parseBody(raw);
  const delivery = request.headers.get('linear-delivery') ?? '';
  const now = Date.now();
  if (!uuid.test(delivery) || !Number.isSafeInteger(event.webhookTimestamp)) throw new ApiError('WEBHOOK_FORMAT', 400);
  if (Math.abs(now - event.webhookTimestamp) > minute) throw new ApiError('WEBHOOK_AGE', 401);
  // Linear retries any non-200 response, including 202, even for intentionally ignored events.
  if (event.type !== 'Issue' || !['create', 'update'].includes(event.action)) return json({ ignored: true });
  const issueId = event.data?.id;
  if (typeof issueId !== 'string' || !uuid.test(issueId)) throw new ApiError('ISSUE_ID', 400);
  const result = await env.DB.prepare(`INSERT OR IGNORE INTO deliveries (delivery_id, issue_id, received_at, next_attempt_at)
    VALUES (?, ?, ?, ?)`).bind(delivery, issueId, now, now).run();
  if (result.meta.changes > 0) ctx.waitUntil(tick(env).catch(() => console.error('AgentShip dispatch tick failed')));
  return json({ accepted: true, duplicate: result.meta.changes === 0 });
}

function trusted(request: Request, env: Env) {
  const auth = request.headers.get('authorization') ?? '';
  if (!env.AGENTSHIP_INTERNAL_TOKEN || auth.length > 4096 ||
      !timingSafeEqual(keyHash(auth), keyHash(`Bearer ${env.AGENTSHIP_INTERNAL_TOKEN}`))) {
    throw new ApiError('UNAUTHORIZED', 401);
  }
}

function runIdentity(body: Record<string, unknown>) {
  if (typeof body.runId !== 'string' || !/^[1-9][0-9]{0,19}$/.test(body.runId) ||
      typeof body.runAttempt !== 'number' || !Number.isSafeInteger(body.runAttempt) || body.runAttempt < 1) {
    throw new ApiError('RUN_IDENTITY', 400);
  }
  return { runId: body.runId, runAttempt: body.runAttempt };
}

async function claim(env: Env, id: string, body: Record<string, unknown>) {
  const { runId, runAttempt } = runIdentity(body);
  if (!validSha(body.baseSha)) throw new ApiError('BASE_SHA', 400);
  if (id.startsWith('manual-') && id !== `manual-${runId}`) throw new ApiError('CLAIM_DENIED', 409);
  const now = Date.now();
  const row = await env.DB.prepare(`UPDATE jobs SET status = 'RUNNING', stage = 'prepare', run_id = ?, run_attempt = ?,
      base_sha = ?, run_started_at = ?, updated_at = ?, next_attempt_at = ?
    WHERE job_id = ? AND ((status = 'DISPATCHING' AND source = 'linear' AND (run_id IS NULL OR run_id = ?))
      OR (status = 'QUEUED' AND source = 'manual' AND NOT EXISTS (
        SELECT 1 FROM jobs WHERE status IN ('DISPATCHING', 'RUNNING')))) RETURNING *`)
    .bind(runId, runAttempt, body.baseSha, now, now, now + 5 * minute, id, runId).first<Job>();
  if (!row) throw new ApiError('CLAIM_DENIED', 409);
  return json({ ticket: { ...JSON.parse(row.ticket_json), baseSha: row.base_sha } });
}

async function result(env: Env, id: string, body: Record<string, unknown>) {
  const { runId, runAttempt } = runIdentity(body);
  const { status, eventId, prNumber, errorCode, firstPass } = body;
  if (typeof status !== 'string' || !jobResult.has(status) || typeof eventId !== 'string' ||
      !/^[A-Za-z0-9:-]{1,120}$/.test(eventId) ||
      (firstPass != null && typeof firstPass !== 'boolean') ||
      (status === 'PR_OPEN' && (typeof prNumber !== 'number' || !Number.isSafeInteger(prNumber) || prNumber <= 0)) ||
      (errorCode != null && (typeof errorCode !== 'string' || !/^[A-Z0-9_]{1,60}$/.test(errorCode)))) {
    throw new ApiError('RESULT_FORMAT', 400);
  }
  const now = Date.now();
  const number = status === 'PR_OPEN' ? prNumber : null;
  const url = number ? `https://github.com/${env.GITHUB_REPOSITORY}/pull/${number}` : null;
  const changed = await env.DB.prepare(`UPDATE jobs SET status = ?, result_event = ?, error_code = ?, pr_number = ?,
      pr_url = ?, first_pass = ?, run_finished_at = ?, updated_at = ?, next_attempt_at = ?, next_notify_at = 0, notify_attempts = 0
    WHERE job_id = ? AND status = 'RUNNING' AND run_id = ? AND run_attempt = ? RETURNING job_id`)
    .bind(status, eventId, errorCode ?? null, number, url, firstPass == null ? null : Number(firstPass), now, now, now,
      id, runId, runAttempt).first();
  if (changed) return json({ accepted: true, duplicate: false });
  const seen = await env.DB.prepare(`SELECT result_event, status, error_code FROM jobs WHERE job_id = ? AND run_id = ? AND run_attempt = ?`)
    .bind(id, runId, runAttempt).first<{ result_event: string | null; status: string; error_code: string | null }>();
  if (seen?.result_event === eventId || (seen?.status === 'CANCELED' && status === 'CANCELED' &&
      seen.error_code === errorCode && ['LINEAR_NOT_READY', 'LINEAR_REVISION_CHANGED'].includes(seen.error_code ?? ''))) {
    return json({ accepted: true, duplicate: true });
  }
  throw new ApiError('RESULT_CONFLICT', 409);
}

async function retry(env: Env, id: string) {
  const row = await env.DB.prepare(`SELECT * FROM jobs WHERE job_id = ?`).bind(id).first<Job>();
  if (!row || row.source !== 'linear' || !retryable.has(row.status)) throw new ApiError('RETRY_DENIED', 409);
  const ticket = { ...JSON.parse(row.ticket_json), jobId: `linear-${crypto.randomUUID()}`, baseSha: null } as Ticket;
  const next = await insertTicket(env, ticket, row.retry_generation + 1);
  if (!next) throw new ApiError('RETRY_EXISTS', 409);
  return json({ jobId: next.job_id }, 201);
}

async function counts(env: Env, since: number) {
  const [work, spend] = await Promise.all([
    env.DB.prepare(`SELECT COUNT(*) AS tickets, COUNT(first_pass) AS checked, COALESCE(SUM(first_pass), 0) AS passed,
      COUNT(merge_sha) AS accepted, COUNT(pr_number) AS opened,
      COALESCE(SUM(source = 'manual' AND run_id IS NOT NULL), 0) AS manual,
      COUNT(run_finished_at - run_started_at) AS timed, AVG(run_finished_at - run_started_at) AS elapsed
      FROM jobs WHERE created_at >= ?`).bind(since).first<{
        tickets: number; checked: number; passed: number; accepted: number; opened: number;
        manual: number; timed: number; elapsed: number | null;
      }>(),
    env.DB.prepare(`SELECT COUNT(*) AS stages, COUNT(cost_microusd) AS priced,
      SUM(CASE WHEN cost_status = 'actual' THEN cost_microusd END) AS actual,
      SUM(CASE WHEN cost_status = 'estimated' THEN cost_microusd END) AS estimated,
      COALESCE(SUM(CASE WHEN cost_status = 'reserved' THEN reserved_microusd ELSE 0 END), 0) AS reserved,
      COALESCE(SUM(CASE WHEN cost_status = 'unknown' THEN reserved_microusd ELSE 0 END), 0) AS unknown_held
      FROM model_usage JOIN jobs USING (job_id) WHERE jobs.created_at >= ?`).bind(since).first<{
        stages: number; priced: number; actual: number | null; estimated: number | null; reserved: number; unknown_held: number;
      }>()
  ]);
  const priced = (spend?.actual ?? 0) + (spend?.estimated ?? 0);
  const held = (spend?.reserved ?? 0) + (spend?.unknown_held ?? 0);
  return {
    tickets: work?.tickets ?? 0, firstPassSample: work?.checked ?? 0,
    firstPassRate: work?.checked ? work.passed / work.checked : null,
    acceptedPrCount: work?.accepted ?? 0, openedPrCount: work?.opened ?? 0,
    elapsedSample: work?.timed ?? 0, meanElapsedMs: work?.elapsed ?? null,
    recordedHumanActions: { manualDispatches: work?.manual ?? 0, merges: work?.accepted ?? 0 },
    spend: { pricedStages: spend?.priced ?? 0, stages: spend?.stages ?? 0,
      actualMicrousd: spend?.actual ?? null, estimatedMicrousd: spend?.estimated ?? null,
      reservedMicrousd: spend?.reserved ?? 0, unknownHeldMicrousd: spend?.unknown_held ?? 0, heldMicrousd: held },
    pricedMicrousdPerAcceptedPr: work?.accepted && spend?.priced ? Math.round(priced / work.accepted) : null,
    heldMicrousdPerAcceptedPr: work?.accepted && spend?.stages ? Math.round(held / work.accepted) : null
  };
}

async function route(request: Request, env: Env, ctx: ExecutionContext) {
  const path = new URL(request.url).pathname;
  if (path === '/health' && request.method === 'GET') {
    await env.DB.prepare('SELECT job_id FROM jobs LIMIT 1').first();
    return json({ ok: true });
  }
  if (path === '/webhooks/linear' && request.method === 'POST') return webhook(request, env, ctx);
  if (!path.startsWith('/internal/')) throw new ApiError('NOT_FOUND', 404);
  trusted(request, env);
  if (path === '/internal/summary' && request.method === 'GET') {
    const since = Date.now() - 7 * 24 * 60 * minute;
    const { results } = await env.DB.prepare(`SELECT status, COUNT(*) AS count,
      SUM(CASE WHEN pr_number IS NOT NULL THEN 1 ELSE 0 END) AS prs
      FROM jobs WHERE created_at >= ? GROUP BY status`).bind(since).all();
    const [budget, metrics] = await Promise.all([budgetSummary(env, since), counts(env, since)]);
    return json({ since: new Date(since).toISOString(), jobs: results, budget, metrics });
  }
  if (request.method !== 'POST') throw new ApiError('METHOD', 405);
  const body = parseBody(await rawBody(request, 32_000));
  if (path === '/internal/deployments') {
    return json(await recordDeployment(env, { ...runIdentity(body), sha: body.sha, status: body.status, url: body.url }));
  }
  if (path === '/internal/jobs/manual') {
    const { runId } = runIdentity(body);
    let ticket: Ticket;
    try {
      ticket = normalizeTicket({ ...body.ticket, jobId: `manual-${runId}`, source: 'manual' });
    } catch {
      throw new ApiError('TICKET_CONTRACT', 422);
    }
    const row = await insertTicket(env, ticket);
    if (!row) throw new ApiError('ALREADY_REGISTERED', 409);
    if (row.status === 'NEEDS_REVIEW') return json({ status: 'NEEDS_REVIEW' }, 202);
    try {
      return await claim(env, ticket.jobId, body);
    } catch (error) {
      await env.DB.prepare(`UPDATE jobs SET status = 'CANCELED', error_code = 'MANUAL_ADMISSION_DENIED', updated_at = ?
        WHERE job_id = ? AND status = 'QUEUED'`).bind(Date.now(), ticket.jobId).run();
      throw error;
    }
  }
  const routeMatch = /^\/internal\/jobs\/([^/]+)\/(claim|result|retry|stage)$/.exec(path);
  if (!routeMatch || !validJobId(routeMatch[1])) throw new ApiError('NOT_FOUND', 404);
  const [, id, operation] = routeMatch;
  if (operation === 'claim') return claim(env, id, body);
  if (operation === 'result') return result(env, id, body);
  if (operation === 'stage') return json(await recordStage(env, id, runIdentity(body), body));
  return retry(env, id);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext) {
    try {
      return await route(request, env, ctx);
    } catch (error) {
      if (error instanceof ApiError) return json({ error: error.code }, error.status);
      console.error('AgentShip route failed');
      return json({ error: 'INTERNAL' }, 503);
    }
  },
  async scheduled(_controller: ScheduledController, env: Env) {
    await tick(env);
  }
} satisfies ExportedHandler<Env>;
