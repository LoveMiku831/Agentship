import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { allowedPath, matchesTicketScope } from './ticket.mjs';
import { planSchema, validatePlan } from './models.mjs';
import { modelSettings } from './model-policy.mjs';
import { normalizeUsage, providerRequest, reasoningFields } from './providers.mjs';

export async function requestPlan(ticket, stage, key, options = {}) {
  const { provider, model } = modelSettings(stage, options.config);
  if (!model.capabilities.planning) throw new Error('MODEL_PLAN_UNSUPPORTED');
  const paths = options.paths ?? execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0')
    .filter(path => allowedPath(path) && matchesTicketScope(path, ticket)).slice(0, 80);
  const system = readFileSync(new URL('../prompts/plan.md', import.meta.url), 'utf8');
  const payload = JSON.stringify({ ticket, paths });
  const responses = provider.protocol === 'responses';
  const jsonFormat = { type: 'json_schema', name: 'agentship_plan', strict: true, schema: planSchema };
  const body = { model: stage.model, ...reasoningFields(provider, model, stage.effort) };
  if (responses) {
    Object.assign(body, {
      store: false, tools: [], max_output_tokens: 2400, input: [
        { role: 'developer', content: system }, { role: 'user', content: payload }
      ]
    });
    if (model.capabilities.json === 'schema') body.text = { format: jsonFormat };
    if (model.capabilities.json === 'object') body.text = { format: { type: 'json_object' } };
  } else {
    Object.assign(body, { max_tokens: 2400, messages: [
      { role: 'system', content: system }, { role: 'user', content: payload }
    ] });
    if (model.capabilities.json === 'schema') {
      const { type, ...schema } = jsonFormat;
      body.response_format = { type, json_schema: schema };
    }
    if (model.capabilities.json === 'object') body.response_format = { type: 'json_object' };
  }
  const response = await providerRequest(provider, responses ? 'responses' : 'chat/completions', key, {
    fetch: options.fetch, signal: AbortSignal.timeout(stage.timeoutMs), body
  });
  if (!response.ok) throw new Error(response.status === 404 ? 'MODEL_NOT_FOUND' : `PLAN_HTTP_${response.status}`);
  const result = await response.json();
  const usage = normalizeUsage(provider.protocol, result.usage, model.capabilities.usage);
  const choice = result.choices?.[0];
  const finished = responses ? result.status === 'completed' : choice?.finish_reason === 'stop';
  let plan = null;
  let failure = 'PLAN_INCOMPLETE';
  if (finished) {
    const content = responses ? result.output?.flatMap(item => item.content ?? [])
      .filter(item => item.type === 'output_text').map(item => item.text).join('') : choice?.message?.content;
    try {
      plan = validatePlan(JSON.parse(content), ticket);
      failure = null;
    } catch (error) {
      failure = error.message === 'PLAN_SCOPE' ? 'PLAN_SCOPE' : 'PLAN_SCHEMA';
    }
  }
  return { plan, usage, usageStatus: usage ? 'reported' : 'unknown', failure, provider: stage.provider,
    model: stage.model };
}
