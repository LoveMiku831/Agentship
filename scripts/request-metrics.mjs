// Observe only outbound inference fetches, after local authorization and pacing.
// Never forward request options, tool names, URLs, prompts, responses or errors.
export function requestMetrics(stage, attempt, emit = line => console.log(line)) {
  if (!['plan', 'code', 'repair'].includes(stage) || ![1, 2].includes(attempt)) {
    throw new Error('INVALID_METRICS_STAGE');
  }
  let sequence = 0;
  let completed = 0;
  let failed = 0;
  function record(fields) {
    try {
      emit('AGENTSHIP_METRIC_V1 ' + JSON.stringify({ stage, attempt, ...fields }));
    } catch {
      // Logging must not change execution, retry or settlement.
    }
  }
  return {
    wrap(transport = fetch) {
      return async (...args) => {
        const seq = ++sequence;
        record({ event: 'start', seq });
        const start = performance.now();
        let http = null;
        try {
          const response = await transport(...args);
          if (Number.isInteger(response.status) && response.status >= 100 && response.status <= 599) {
            http = response.status;
          }
          return response;
        } finally {
          // A response header is not proof of a complete stream or a valid plan.
          record({ event: 'response', seq, http, headerMs: Math.round(performance.now() - start) });
        }
      };
    },
    tool(status) {
      if (status === 'completed') completed++;
      if (status === 'error') failed++;
    },
    finish() {
      record({ event: 'end', requests: sequence, toolsCompleted: completed, toolsFailed: failed });
    }
  };
}
