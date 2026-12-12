import { ApiError, runName } from './types';
import type { Env, Job } from './types';

type GraphQLResponse<T> = { data?: T; errors?: Array<{ extensions?: { code?: string } }> };
type LinearLink = { id: string } | null;
export type Issue = {
  id: string; identifier: string; title: string; description: string | null; archivedAt: string | null;
  team: LinearLink; project: LinearLink; state: LinearLink; labels: { nodes: Array<{ id: string }> };
};
type Run = { id: number; status: string; conclusion: string | null; display_title: string };
type Pull = { number: number; state: 'open' | 'closed'; merged_at: string | null; merge_commit_sha: string | null;
  base: { ref: string }; head: { ref: string; repo: { full_name: string } | null } };

async function request(url: string, init: RequestInit, service: string) {
  let response: Response;
  try {
    response = await fetch(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(9_000) });
  } catch {
    throw new ApiError(`${service}_NETWORK`, 502, true);
  }
  if (!response.ok) {
    const temporary = response.status === 429 || response.status >= 500 ||
      response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after');
    throw new ApiError(`${service}_HTTP_${response.status}`, 502, temporary);
  }
  return response;
}

async function linear<T>(env: Env, query: string, variables: Record<string, unknown>): Promise<T> {
  if (!env.LINEAR_API_KEY) throw new ApiError('LINEAR_CONFIG', 503);
  const res = await request('https://api.linear.app/graphql', {
    method: 'POST', headers: { authorization: env.LINEAR_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables })
  }, 'LINEAR');
  const value = await res.json<GraphQLResponse<T>>();
  if (!value.data || value.errors?.length) {
    throw new ApiError('LINEAR_GRAPHQL', 502, value.errors?.some(error =>
      ['RATELIMITED', 'INTERNAL_SERVER_ERROR'].includes(error.extensions?.code ?? '')));
  }
  return value.data;
}

export async function getIssue(env: Env, id: string) {
  const data = await linear<{ issue: Issue | null }>(env, `query AgentShipIssue($id: String!) {
    issue(id: $id) { id identifier title description archivedAt team { id } project { id }
      state { id } labels(first: 100) { nodes { id } } }
  }`, { id });
  return data.issue;
}

export async function notifyLinear(env: Env, job: Job) {
  if (!job.issue_id) return;
  const marker = `<!-- agentship:${job.job_id}:${job.status} -->`;
  const data = await linear<{ issue: { state: LinearLink; comments: { nodes: Array<{ body: string }> } } | null }>(
    env, `query AgentShipComments($id: String!) {
      issue(id: $id) { state { id } comments(first: 50) { nodes { body } } }
    }`, { id: job.issue_id });
  if (!data.issue) return;
  if (!data.issue.comments.nodes.some(comment => comment.body.includes(marker))) {
    const run = job.run_id ? `[GitHub run](https://github.com/${env.GITHUB_REPOSITORY}/actions/runs/${job.run_id})` : null;
    const pr = job.pr_url ? `[Pull request](${job.pr_url})` : null;
    const deployment = job.deployment_url ? `[Deployment](${job.deployment_url})` : null;
    const body = [`AgentShip · ${job.status}${job.error_code ? ` (${job.error_code})` : ''}`,
      [run, pr, deployment].filter(Boolean).join(' · '), marker].filter(Boolean).join('\n\n');
    const result = await linear<{ commentCreate: { success: boolean } }>(
      env, `mutation AgentShipComment($id: String!, $body: String!) {
        commentCreate(input: {issueId: $id, body: $body}) { success }
      }`, { id: job.issue_id, body });
    if (!result.commentCreate.success) throw new ApiError('LINEAR_COMMENT_FAILED', 502, true);
  }
  if (job.status === 'DEPLOYED' && env.LINEAR_DONE_STATE_ID && data.issue.state?.id === env.LINEAR_READY_STATE_ID) {
    const result = await linear<{ issueUpdate: { success: boolean } }>(env,
      `mutation AgentShipDone($id: String!, $state: String!) {
        issueUpdate(id: $id, input: {stateId: $state}) { success }
      }`, { id: job.issue_id, state: env.LINEAR_DONE_STATE_ID });
    if (!result.issueUpdate.success) throw new ApiError('LINEAR_STATE_FAILED', 502, true);
  }
}

export function github(env: Env, path: string, method = 'GET', body?: unknown) {
  if (!env.GITHUB_DISPATCH_TOKEN || !/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPOSITORY)) {
    throw new ApiError('GITHUB_CONFIG', 503);
  }
  return request(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/${path}`, {
    method, headers: {
      authorization: `Bearer ${env.GITHUB_DISPATCH_TOKEN}`, accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28', 'user-agent': 'agentship-dispatcher', 'content-type': 'application/json'
    },
    body: body == null ? undefined : JSON.stringify(body)
  }, 'GITHUB');
}

export function dispatch(env: Env, jobId: string) {
  return github(env, 'actions/workflows/agentship.yml/dispatches', 'POST', {
    ref: 'main', inputs: { job_id: jobId }
  });
}

export async function readRun(env: Env, job: Job) {
  if (job.run_id) return (await github(env, `actions/runs/${job.run_id}`)).json<Run>();
  const since = new Date(job.created_at - 60_000).toISOString();
  const query = new URLSearchParams({ event: 'workflow_dispatch', branch: 'main', per_page: '100', created: `>=${since}` });
  const data = await (await github(env, `actions/workflows/agentship.yml/runs?${query}`)).json<{ workflow_runs: Run[] }>();
  return data.workflow_runs.find(run => run.display_title === runName(job.job_id) && run.status !== 'completed') ??
    data.workflow_runs.find(run => run.display_title === runName(job.job_id)) ?? null;
}

export async function readPull(env: Env, job: Job): Promise<Pull | null> {
  let pull: Pull | undefined;
  if (job.pr_number) pull = await (await github(env, `pulls/${job.pr_number}`)).json<Pull>();
  else {
    const params = new URLSearchParams({
      state: 'all', base: 'main', head: `${env.GITHUB_REPOSITORY.split('/')[0]}:agent/${job.job_id}`
    });
    [pull] = await (await github(env, `pulls?${params}`)).json<Pull[]>();
  }
  if (!pull || pull.base.ref !== 'main' || pull.head.ref !== `agent/${job.job_id}`) return null;
  if (pull.head.repo?.full_name.toLowerCase() !== env.GITHUB_REPOSITORY.toLowerCase()) return null;
  return pull;
}
