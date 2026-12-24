import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { normalizeTicket, validJobId, validSha } from './ticket.mjs';
import { selectRoute, stageFor } from './models.mjs';
import { activePolicyFingerprint, modelSettings } from './model-policy.mjs';
import { requestPlan } from './plan.mjs';

export const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
export const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2));
export const identity = env => ({ runId: env.GITHUB_RUN_ID, runAttempt: Number(env.GITHUB_RUN_ATTEMPT), baseSha: env.GITHUB_SHA });

export function outputs(values, env = process.env) {
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, Object.entries(values)
    .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]/g, '')}\n`).join(''));
}

export async function workerCall(env, path, data, transport = fetch) {
  if (!env.AGENTSHIP_WORKER_URL || !env.AGENTSHIP_INTERNAL_TOKEN) throw new Error('WORKER_CONFIG');
  const origin = new URL(env.AGENTSHIP_WORKER_URL);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if ((origin.protocol !== 'https:' && !(local && origin.protocol === 'http:')) ||
      origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/') {
    throw new Error('WORKER_URL');
  }
  const response = await transport(new URL(path, origin), {
    method: data === undefined ? 'GET' : 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { authorization: `Bearer ${env.AGENTSHIP_INTERNAL_TOKEN}`, 'content-type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data)
  });
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const code = typeof detail?.error === 'string' && /^[A-Z0-9_]{1,64}$/.test(detail.error) ? detail.error : null;
    const error = new Error(code ?? `WORKER_HTTP_${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function prompt(directory, ticket, plan) {
  const template = readFileSync(new URL('../prompts/code.md', import.meta.url), 'utf8');
  writeFileSync(join(directory, 'prompt.md'), `${template}\n${JSON.stringify({ ticket, plan })}\n`);
}

export async function prepareRun(env, directory, call = workerCall) {
  const { runId, baseSha } = identity(env);
  const linear = Boolean(env.LINEAR_JOB_ID);
  const mode = linear ? 'live' : env.TASK_MODE || 'mock';
  const jobId = env.LINEAR_JOB_ID || `manual-${runId}`;
  if (!validJobId(jobId) || !validSha(baseSha) || !['live', 'mock', 'smoke'].includes(mode)) throw new Error('RUN_FORMAT');
  if (mode === 'smoke') {
    throw new Error('UNMETERED_SMOKE_DISABLED');
  }
  const title = env.TASK_TITLE || (mode === 'mock' ? 'Verify the synthetic lesson fixture' : '');
  const raw = {
    jobId, source: 'manual', baseSha, title, description: env.TASK_DESCRIPTION || title,
    acceptance: env.TASK_ACCEPTANCE || 'All quality gates pass.',
    complexity: mode === 'smoke' ? 'simple' : env.TASK_COMPLEXITY || 'simple'
  };
  let ticket;
  if (mode === 'live') {
    const path = linear ? `/internal/jobs/${jobId}/claim` : '/internal/jobs/manual';
    let claim;
    try {
      claim = await call(env, path, { ...identity(env), ...(linear ? {} : { ticket: raw }) });
    } catch (error) {
      if (error.status === 409) return { mode, jobId, state: 'CLAIM_DENIED', claimed: false };
      throw error;
    }
    if (claim.status === 'NEEDS_REVIEW') return { mode, jobId, state: 'NEEDS_REVIEW', claimed: false };
    ticket = claim.ticket;
    if (ticket?.jobId !== jobId || ticket?.baseSha !== baseSha) throw new Error('CLAIM_IDENTITY');
  } else {
    ticket = normalizeTicket(raw);
  }
  const route = selectRoute(ticket);
  const secret = stage => mode === 'live' && stage ? modelSettings(stage).provider.secret : '';
  const run = { mode, jobId, state: route.status, claimed: mode === 'live', repairs: route.repairs?.length ?? 0,
    policyHash: activePolicyFingerprint, planSecret: secret(route.plan), codeSecret: secret(route.code),
    repairSecret: secret(route.repairs?.[0]), escalationSecret: secret(route.repairs?.[1]) };
  mkdirSync(directory, { recursive: true });
  writeJson(join(directory, 'ticket.json'), ticket);
  writeJson(join(directory, 'run.json'), run);
  prompt(directory, ticket, null);
  return run;
}

export function selectedStage(directory, stage, attempt) {
  const run = readJson(join(directory, 'run.json'));
  if (run.policyHash !== activePolicyFingerprint) throw new Error('POLICY_MISMATCH');
  const ticket = readJson(join(directory, 'ticket.json'));
  const spec = stageFor(ticket, stage, attempt);
  return { run, ticket, spec };
}

export async function reserveStage(env, directory, stage, attempt, call = workerCall) {
  const { run, spec } = selectedStage(directory, stage, attempt);
  if (!spec) return { authorized: false, reason: 'STAGE_ROUTE_DENIED' };
  if (run.mode === 'mock') {
    return { ...spec, authorized: true };
  }
  if (run.mode !== 'live' || !run.claimed) return { authorized: false, reason: 'MODE_DENIED' };
  const payload = { ...identity(env), ...spec, action: 'reserve', stage, attempt, policyHash: activePolicyFingerprint };
  const endpoint = `/internal/jobs/${run.jobId}/stage`;
  let reservation = await call(env, endpoint, payload);
  for (let retry = 1; reservation.reason === 'LINEAR_RECHECK_RETRY' && retry < 4; retry++) {
    await sleep(1_000 * 2 ** (retry - 1));
    reservation = await call(env, endpoint, payload);
  }
  if (reservation.authorized && (reservation.policyHash !== activePolicyFingerprint ||
      Object.entries(spec).some(([key, value]) => reservation[key] !== value))) {
    throw new Error('POLICY_MISMATCH');
  }
  return reservation;
}

export async function planRun(env, directory, dependencies = {}) {
  const call = dependencies.call ?? workerCall;
  const planner = dependencies.planner ?? requestPlan;
  const { run, ticket, spec } = selectedStage(directory, 'plan', 1);
  if (!spec || run.mode === 'mock') return { state: 'READY', planned: false };
  const key = env.MODEL_API_KEY ?? env[modelSettings(spec).provider.secret];
  if (!key) return { state: 'FAILED', reason: 'MODEL_SECRET_MISSING' };
  const reservation = await reserveStage(env, directory, 'plan', 1, call);
  if (!reservation.authorized) return {
    state: reservation.reason === 'BLOCKED_BUDGET' ? 'BLOCKED_BUDGET' : 'FAILED', reason: reservation.reason
  };
  let result;
  try {
    result = await planner(ticket, reservation, key);
  } catch (error) {
    const failure = /^(MODEL_NOT_FOUND|PLAN_HTTP_[45]\d\d)$/.test(error.message) ? error.message : 'PLAN_UNAVAILABLE';
    result = { usage: null, failure, plan: null };
  }
  await settleStage(env, run.jobId, 'plan', 1, result.usage, undefined, call);
  if (!result.plan) return { state: 'FAILED', reason: result.failure };
  prompt(directory, ticket, result.plan);
  return { state: 'READY', planned: true };
}

export function settleStage(env, jobId, stage, attempt, usage, usageSource, call = workerCall) {
  return call(env, `/internal/jobs/${jobId}/stage`, {
    ...identity(env), action: 'settle', stage, attempt, policyHash: activePolicyFingerprint, usage, usageSource
  });
}
