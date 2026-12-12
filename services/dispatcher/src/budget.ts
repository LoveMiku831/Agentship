import { estimateCost, selectRoute, stageFor } from '../../../scripts/models.mjs';
import { activePolicyFingerprint, modelPolicy, modelSettings } from '../../../scripts/model-policy.mjs';
import { ApiError } from './types';
import { staleLinearReason } from './queue';
import type { Env, Job, Ticket } from './types';

const charge = "CASE WHEN cost_status IN ('estimated','actual') THEN cost_microusd ELSE reserved_microusd END";
const monthOf = (now: number) => new Date(now).toISOString().slice(0, 7);
type Identity = { runId: string; runAttempt: number };
type Usage = { model: string; cost_status: string; cost_microusd: number | null; month: string };

export async function recordStage(env: Env, id: string, identity: Identity, body: Record<string, unknown>) {
  const { action, stage, attempt } = body;
  if (!['reserve', 'settle'].includes(String(action)) ||
      !['plan', 'code', 'repair'].includes(String(stage)) || (attempt !== 1 && attempt !== 2)) {
    throw new ApiError('STAGE_FORMAT', 400);
  }
  if (body.policyHash !== activePolicyFingerprint) throw new ApiError('POLICY_MISMATCH', 409);
  const job = await env.DB.prepare(`SELECT * FROM jobs WHERE job_id = ? AND status = 'RUNNING'
    AND run_id = ? AND run_attempt = ?`).bind(id, identity.runId, identity.runAttempt).first<Job>();
  if (!job) throw new ApiError('STAGE_DENIED', 409);
  const ticket = JSON.parse(job.ticket_json) as Ticket;
  const route = selectRoute(ticket);
  const spec = stageFor(ticket, stage, attempt);
  if (!spec || route.status !== 'READY') throw new ApiError('STAGE_ROUTE_DENIED', 409);
  const { model } = modelSettings(spec);
  const backend = stage === 'plan' ? 'http' : spec.backend;
  const now = Date.now();
  if (action === 'reserve') {
    if (body.key !== spec.key || body.model !== spec.model || body.provider !== spec.provider ||
        body.backend !== spec.backend || body.effort !== spec.effort) throw new ApiError('POLICY_MISMATCH', 409);
    let stale;
    try {
      stale = await staleLinearReason(env, job);
    } catch (error) {
      if (error instanceof ApiError && error.temporary) return { authorized: false, reason: 'LINEAR_RECHECK_RETRY' };
      throw error;
    }
    if (stale) {
      await env.DB.prepare(`UPDATE jobs SET status = 'CANCELED', error_code = ?, updated_at = ?, run_finished_at = ?,
        next_notify_at = 0 WHERE job_id = ? AND status = 'RUNNING' AND run_id = ? AND run_attempt = ?`)
        .bind(stale, now, now, id, identity.runId, identity.runAttempt).run();
      return { authorized: false, reason: stale };
    }
    const month = monthOf(now);
    const required = stage === 'plan' ? null : stage === 'code' ? (route.plan ? 'plan' : null) :
      attempt === 1 ? 'code' : 'repair';
    // Budget and replay checks share one atomic write in D1.
    const row = await env.DB.prepare(`INSERT INTO model_usage (job_id, stage, attempt, month, model, reserved_microusd, created_at,
      provider, backend, policy_version, policy_hash)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM jobs WHERE job_id = ? AND status = 'RUNNING' AND run_id = ? AND run_attempt = ?)
      AND (? IS NULL OR EXISTS (SELECT 1 FROM model_usage WHERE job_id = ? AND stage = ? AND attempt = 1
        AND (? <> 'plan' OR cost_status <> 'reserved')))
      AND NOT EXISTS (SELECT 1 FROM model_usage WHERE job_id = ? AND stage = ? AND attempt = ?)
      AND (SELECT COALESCE(SUM(${charge}), 0) FROM model_usage WHERE month = ?) + ? <= ?
      AND (SELECT COALESCE(SUM(${charge}), 0) FROM model_usage WHERE job_id = ?) + ? <= ?
      RETURNING model`)
      .bind(id, stage, attempt, month, spec.model, spec.reserve, now, spec.provider, backend, modelPolicy.version, activePolicyFingerprint,
        id, identity.runId, identity.runAttempt, required, id, required, required,
        id, stage, attempt, month, spec.reserve, modelPolicy.budget.limit, id, spec.reserve, route.cap).first();
    if (row) {
      await env.DB.prepare(`UPDATE jobs SET stage = ?, updated_at = ? WHERE job_id = ? AND status = 'RUNNING'`)
        .bind(stage, now, id).run();
      return { ...spec, authorized: true, policyHash: activePolicyFingerprint, reserved: spec.reserve, month };
    }
    const existing = await env.DB.prepare(`SELECT 1 FROM model_usage WHERE job_id = ? AND stage = ? AND attempt = ?`)
      .bind(id, stage, attempt).first();
    if (existing) return { authorized: false, reason: 'DUPLICATE_STAGE' };
    const prerequisite = !required || await env.DB.prepare(`SELECT 1 FROM model_usage WHERE job_id = ? AND stage = ?
      AND attempt = 1 AND (? <> 'plan' OR cost_status <> 'reserved')`).bind(id, required, required).first();
    return { authorized: false, reason: prerequisite ? 'BLOCKED_BUDGET' : 'STAGE_ORDER' };
  }

  // Codex Action has no reliable structured usage artifact. Preserve the entire reservation.
  const source = stage === 'plan' ? 'provider' : backend === 'opencode' && body.usageSource === 'provider_proxy' ? 'provider_proxy' : null;
  const reported = source && body.usage && typeof body.usage === 'object'
    ? body.usage as { input: number; cacheRead?: number; cacheWrite?: number; output: number; reasoning?: number }
    : null;
  const cost = estimateCost(reported, model.price);
  const changed = await env.DB.prepare(`UPDATE model_usage SET cost_status = ?, cost_microusd = ?, usage_source = ?,
      input_tokens = ?, cache_read_tokens = ?, cache_write_tokens = ?, output_tokens = ?, reasoning_tokens = ?, settled_at = ?
    WHERE job_id = ? AND stage = ? AND attempt = ? AND cost_status = 'reserved' AND policy_hash = ?
      AND EXISTS (SELECT 1 FROM jobs WHERE job_id = ? AND status = 'RUNNING' AND run_id = ? AND run_attempt = ?)
    RETURNING month, model, cost_status, cost_microusd`)
    .bind(cost === null ? 'unknown' : 'estimated', cost, cost === null ? 'unavailable' : source,
      cost === null ? null : reported?.input, cost === null ? null : reported?.cacheRead ?? 0,
      cost === null ? null : reported?.cacheWrite ?? 0, cost === null ? null : reported?.output,
      cost === null ? null : reported?.reasoning ?? 0, now, id, stage, attempt, activePolicyFingerprint, id, identity.runId, identity.runAttempt)
    .first<Usage>();
  const row = changed ?? await env.DB.prepare(`SELECT month, model, cost_status, cost_microusd
    FROM model_usage WHERE job_id = ? AND stage = ? AND attempt = ?`).bind(id, stage, attempt).first<Usage>();
  if (!row || row.cost_status === 'reserved') throw new ApiError('RESERVATION_MISSING', 409);
  return { ...row, duplicate: !changed };
}

export async function budgetSummary(env: Env, since: number) {
  const month = monthOf(Date.now());
  const [monthly, usage] = await Promise.all([
    env.DB.prepare(`SELECT COALESCE(SUM(${charge}), 0) AS consumed, COUNT(*) AS stages,
      COALESCE(SUM(cost_status IN ('estimated','actual')), 0) AS priced
      FROM model_usage WHERE month = ?`).bind(month).first<{ consumed: number; stages: number; priced: number }>(),
    env.DB.prepare(`SELECT job_id, month, stage, attempt, model, provider, backend, policy_version, policy_hash,
      cost_status, usage_source, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens,
      reasoning_tokens, reserved_microusd, cost_microusd
      FROM model_usage WHERE created_at >= ?
      ORDER BY created_at DESC LIMIT 250`).bind(since).all()
  ]);
  const consumed = monthly?.consumed ?? 0;
  return {
    month, policyVersion: modelPolicy.version, policyHash: activePolicyFingerprint,
    limitMicrousd: modelPolicy.budget.limit, consumedMicrousd: consumed,
    remainingMicrousd: Math.max(0, modelPolicy.budget.limit - consumed), warning: consumed >= modelPolicy.budget.warning,
    stages: monthly?.stages ?? 0, pricedStages: monthly?.priced ?? 0, usage: usage.results
  };
}
