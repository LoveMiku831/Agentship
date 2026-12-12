import { workerCall } from './control-plane.mjs';

const mode = process.argv[2] ?? '--json';
if (!['--json', '--csv'].includes(mode)) throw new Error('Use --json or --csv');
const { budget, jobs, metrics, since } = await workerCall(process.env, '/internal/summary');
const dollars = value => value == null ? null : (value / 1_000_000).toFixed(6);
const usage = budget.usage.map(row => ({
  jobId: row.job_id, month: row.month, stage: row.stage, model: row.model, costStatus: row.cost_status,
  attempts: row.attempts, reservedUsd: dollars(row.reserved_microusd), costUsd: dollars(row.cost_microusd)
}));
if (mode === '--csv') {
  const fields = ['jobId', 'month', 'stage', 'model', 'costStatus', 'attempts', 'reservedUsd', 'costUsd'];
  console.log([fields.join(','), ...usage.map(row => fields.map(key => row[key] ?? '').join(','))].join('\n'));
} else {
  console.log(JSON.stringify({
    since, jobs, month: budget.month, consumedUsd: dollars(budget.consumedMicrousd),
    remainingUsd: dollars(budget.remainingMicrousd), warning: budget.warning,
    coverage: { priced: budget.pricedStages, stages: budget.stages },
    metrics, costPerAcceptedPrUsd: {
      priced: dollars(metrics.pricedMicrousdPerAcceptedPr), held: dollars(metrics.heldMicrousdPerAcceptedPr)
    }, usage
  }, null, 2));
}
