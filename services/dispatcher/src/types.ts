import type { normalizeTicket } from '../../../scripts/ticket.mjs';

export type Ticket = ReturnType<typeof normalizeTicket>;

export interface Env {
  DB: D1Database;
  GITHUB_REPOSITORY: string;
  AGENTSHIP_PAGES_URL?: string;
  GITHUB_DISPATCH_TOKEN?: string;
  AGENTSHIP_INTERNAL_TOKEN?: string;
  LINEAR_API_KEY?: string;
  LINEAR_WEBHOOK_SECRET?: string;
  LINEAR_TEAM_ID?: string;
  LINEAR_PROJECT_ID?: string;
  LINEAR_READY_STATE_ID?: string;
  LINEAR_READY_LABEL_ID?: string;
  LINEAR_SIMPLE_LABEL_ID?: string;
  LINEAR_MEDIUM_LABEL_ID?: string;
  LINEAR_COMPLEX_LABEL_ID?: string;
  LINEAR_DONE_STATE_ID?: string;
}

export interface Job {
  job_id: string;
  source: 'manual' | 'linear';
  issue_id: string | null;
  revision_hash: string;
  retry_generation: number;
  ticket_json: string;
  status: string;
  stage: string | null;
  dispatch_attempts: number;
  next_attempt_at: number;
  run_id: string | null;
  run_attempt: number | null;
  base_sha: string | null;
  pr_number: number | null;
  pr_url: string | null;
  merge_sha: string | null;
  deployment_url: string | null;
  error_code: string | null;
  result_event: string | null;
  notified_status: string | null;
  notify_attempts: number;
  next_notify_at: number;
  created_at: number;
  updated_at: number;
}

export const runName = (jobId: string) => `AgentShip ${jobId}`;
export const minute = 60_000;

export class ApiError extends Error {
  constructor(readonly code: string, readonly status: number, readonly temporary = false) {
    super(code);
  }
}
