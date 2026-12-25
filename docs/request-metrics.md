# Model request evidence

Live planning and OpenCode jobs emit one line per event with the prefix `AGENTSHIP_METRIC_V1 ` and a JSON object. Read the exact workflow attempt and trusted inference step only. Do not parse product output or other steps as evidence. No migration, credential or budget change is required. No historical backfill is possible from a stage total.

Group by Actions run ID, run attempt, stage and stage attempt. Join each `start` to its `response` by `seq` within that group. The start occurs immediately before the upstream HTTP transport, after local checks and pacing. Discovery, rejected local calls and local 429 short circuits are excluded. Count HTTP 2xx responses divided by starts and report both counts, 429 responses, transport failures (`http: null`) and unmatched starts separately. A 2xx response does not establish stream completion, tool success, valid output or complete token usage. `headerMs` measures time to response headers or transport failure.

The `end` event records total starts and counts observed completed/error tool events, excluding intermediate states. Counts refer to terminal events reported by the CLI. Never infer unique tool calls or outcomes for missing events. Reconcile the end count with distinct starts. Mark truncated logs, duplicate sequence records, missing ends, unsupported backends and pre-instrumentation runs incomplete. Treat request success rates from incomplete groups as unavailable. Preserve them in the coverage denominator.

Read token usage, reservations and estimated costs separately from the stage ledger. The request events contain no model text, request body, URL, key, tool name or error detail. A stage may include concurrent requests, and one incomplete usage response can leave the entire stage unpriced. Export only the numeric fields and fixed labels before Actions logs expire.

Run `node --test test/request-metrics.test.mjs` for offline checks of concurrency, local rejection, redaction, 429 handling and missing usage.
