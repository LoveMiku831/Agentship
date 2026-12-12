import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizeTicket, validJobId, validSha } from './ticket.mjs';
import { selectRoute, stageFor } from './models.mjs';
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
    const error = new Error(`WORKER_HTTP_${response.status}`);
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
  if (mode === 'smoke' && (env.AGENTSHIP_WORKER_URL || env.AGENTSHIP_ALLOW_UNMETERED_SMOKE !== 'true')) {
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
  const run = { mode, jobId, state: route.status, claimed: mode === 'live', repairs: route.repairs?.length ?? 0 };
  mkdirSync(directory, { recursive: true });
  writeJson(join(directory, 'ticket.json'), ticket);
  writeJson(join(directory, 'run.json'), run);
  prompt(directory, ticket, null);
  return run;
}

export async function reserveStage(env, directory, stage, attempt, call = workerCall) {
  const run = readJson(join(directory, 'run.json'));
  const ticket = readJson(join(directory, 'ticket.json'));
  const spec = stageFor(ticket, stage, attempt);
  if (!spec) return { authorized: false, reason: 'STAGE_ROUTE_DENIED' };
  if (run.mode === 'mock' || (run.mode === 'smoke' && stage === 'code' && attempt === 1)) {
    return { ...spec, authorized: true };
  }
  if (run.mode !== 'live' || !run.claimed) return { authorized: false, reason: 'MODE_DENIED' };
  const reservation = await call(env, `/internal/jobs/${run.jobId}/stage`, {
    ...identity(env), action: 'reserve', stage, attempt, model: spec.model, effort: spec.effort
  });
  if (reservation.authorized && (spec.model !== reservation.model || spec.effort !== reservation.effort)) {
    throw new Error('POLICY_MISMATCH');
  }
  return reservation;
}

export async function planRun(env, directory, dependencies = {}) {
  const call = dependencies.call ?? workerCall;
  const planner = dependencies.planner ?? requestPlan;
  const run = readJson(join(directory, 'run.json'));
  const ticket = readJson(join(directory, 'ticket.json'));
  if (!stageFor(ticket, 'plan', 1) || run.mode === 'mock') return { state: 'READY', planned: false };
  if (!env.OPENAI_API_KEY) return { state: 'FAILED', reason: 'OPENAI_CONFIG' };
  const reservation = await reserveStage(env, directory, 'plan', 1, call);
  if (!reservation.authorized) return {
    state: reservation.reason === 'BLOCKED_BUDGET' ? 'BLOCKED_BUDGET' : 'FAILED', reason: reservation.reason
  };
  let result;
  try {
    result = await planner(ticket, reservation, env.OPENAI_API_KEY);
  } catch {
    result = { usage: null, failure: 'PLAN_UNAVAILABLE', plan: null };
  }
  await call(env, `/internal/jobs/${run.jobId}/stage`, {
    ...identity(env), action: 'settle', stage: 'plan', attempt: 1, usage: result.usage
  });
  if (!result.plan) return { state: 'FAILED', reason: result.failure };
  prompt(directory, ticket, result.plan);
  return { state: 'READY', planned: true };
}
