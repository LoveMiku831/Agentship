import { workerCall } from './control-plane.mjs';

const mode = process.argv[2] ?? '--json';
if (!['--json', '--csv'].includes(mode)) throw new Error('Use --json or --csv');
const { budget, jobs, metrics, since } = await workerCall(process.env, '/internal/summary');
const dollars = value => value == null ? null : (value / 1_000_000).toFixed(6);
const usage = budget.usage.map(row => ({
  jobId: row.job_id, month: row.month, stage: row.stage, attempt: row.attempt, provider: row.provider, model: row.model,
  backend: row.backend, policyVersion: row.policy_version, policyHash: row.policy_hash, costStatus: row.cost_status,
  usageSource: row.usage_source, inputTokens: row.input_tokens, outputTokens: row.output_tokens,
  cacheReadTokens: row.cache_read_tokens, cacheWriteTokens: row.cache_write_tokens, reasoningTokens: row.reasoning_tokens,
  reservedUsd: dollars(row.reserved_microusd), costUsd: dollars(row.cost_microusd)
}));
if (mode === '--csv') {
  const fields = ['jobId', 'month', 'stage', 'attempt', 'provider', 'model', 'backend', 'policyVersion', 'policyHash',
    'costStatus', 'usageSource', 'inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens',
    'reservedUsd', 'costUsd'];
  console.log([fields.join(','), ...usage.map(row => fields.map(key => row[key] ?? '').join(','))].join('\n'));
} else {
  console.log(JSON.stringify({
    since, jobs, month: budget.month, policyVersion: budget.policyVersion, policyHash: budget.policyHash,
    consumedUsd: dollars(budget.consumedMicrousd),
    remainingUsd: dollars(budget.remainingMicrousd), warning: budget.warning,
    coverage: { priced: budget.pricedStages, stages: budget.stages },
    weeklyUsd: {
      actual: dollars(metrics.spend.actualMicrousd), estimated: dollars(metrics.spend.estimatedMicrousd),
      reserved: dollars(metrics.spend.reservedMicrousd), unknownHeld: dollars(metrics.spend.unknownHeldMicrousd)
    },
    metrics, costPerAcceptedPrUsd: {
      priced: dollars(metrics.pricedMicrousdPerAcceptedPr), held: dollars(metrics.heldMicrousdPerAcceptedPr)
    }, usage
  }, null, 2));
}
