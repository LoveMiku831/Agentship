import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { allowedPath, matchesTicketScope } from './ticket.mjs';
import { planSchema, validatePlan } from './models.mjs';

export async function requestPlan(ticket, stage, key, options = {}) {
  if (!key) throw new Error('OPENAI_CONFIG');
  const paths = options.paths ?? execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0')
    .filter(path => allowedPath(path) && matchesTicketScope(path, ticket)).slice(0, 80);
  const system = readFileSync(new URL('../prompts/plan.md', import.meta.url), 'utf8');
  const response = await (options.fetch ?? fetch)('https://api.openai.com/v1/responses', {
    method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(80_000), redirect: 'error',
    body: JSON.stringify({
      model: stage.model, reasoning: { effort: stage.effort }, store: false, tools: [],
      max_output_tokens: 2400, input: [
        { role: 'developer', content: system },
        { role: 'user', content: JSON.stringify({ ticket, paths }) }
      ],
      text: { format: { type: 'json_schema', name: 'agentship_plan', strict: true, schema: planSchema } }
    })
  });
  if (!response.ok) throw new Error(`PLAN_HTTP_${response.status}`);
  const result = await response.json();
  const usage = result.usage ? {
    input: result.usage.input_tokens, cacheRead: result.usage.input_tokens_details?.cached_tokens ?? 0,
    output: result.usage.output_tokens, reasoning: result.usage.output_tokens_details?.reasoning_tokens ?? 0
  } : null;
  let plan = null;
  let failure = 'PLAN_INCOMPLETE';
  if (result.status === 'completed') {
    const text = result.output?.flatMap(item => item.content ?? [])
      .filter(item => item.type === 'output_text').map(item => item.text).join('');
    try {
      plan = validatePlan(JSON.parse(text), ticket);
      failure = null;
    } catch (error) {
      failure = error.message === 'PLAN_SCOPE' ? 'PLAN_SCOPE' : 'PLAN_SCHEMA';
    }
  }
  return { plan, usage, failure, model: result.model };
}
