import { allowedPath, matchesTicketScope, policy } from './ticket.mjs';

const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => nonnegative(value) && value > 0;

export function validatePolicy(config) {
  const { models, budget } = config;
  if (!positive(budget.limit) || !positive(budget.warning) || budget.warning > budget.limit) {
    throw new Error('Invalid budget policy');
  }
  for (const tier of ['cheap', 'strong']) {
    const price = models.prices[models[tier]];
    if (!/^[a-z0-9.-]+$/.test(models[tier] ?? '') || !price || !positive(price.input) ||
        !positive(price.output) || !nonnegative(price.cacheRead) ||
        (price.cacheWrite !== null && !nonnegative(price.cacheWrite)) ||
        !positive(price.maxStandardInput) || !price.source.startsWith('https://') ||
        !/^\d{4}-\d{2}-\d{2}$/.test(price.verified)) throw new Error('Unpriced or invalid configured model');
  }
  for (const name of ['simple', 'medium', 'complex']) {
    const route = budget.routes[name];
    if (!route?.code || !positive(route.cap) || route.cap > budget.limit ||
        !Array.isArray(route.repairs) || route.repairs.length > 2 ||
        (name === 'simple' ? route.plan !== null : !route.plan)) throw new Error('Invalid model route');
    const stages = [route.plan, route.code, ...route.repairs].filter(Boolean);
    if (stages.some(stage => !['cheap', 'strong'].includes(stage.tier) ||
        !['low', 'medium', 'high'].includes(stage.effort) || !positive(stage.reserve)) ||
        stages.reduce((total, stage) => total + stage.reserve, 0) > route.cap) throw new Error('Invalid stage reservation');
  }
  return config;
}

validatePolicy(policy);

export function selectRoute(ticket, config = policy) {
  if (config !== policy) validatePolicy(config);
  if (ticket.risk !== 'product' || !ticket.allowedScope.length) return { status: 'NEEDS_REVIEW' };
  const rule = config.budget.routes[ticket.complexity] ?? config.budget.routes.medium;
  const materialize = stage => stage && { model: config.models[stage.tier], effort: stage.effort, reserve: stage.reserve };
  return { status: 'READY', cap: rule.cap, plan: materialize(rule.plan), code: materialize(rule.code), repairs: rule.repairs.map(materialize) };
}

export function stageFor(ticket, stage, attempt) {
  const route = selectRoute(ticket);
  if (route.status !== 'READY') return null;
  if (stage === 'repair') return route.repairs[attempt - 1] ?? null;
  if (attempt === 1 && (stage === 'plan' || stage === 'code')) return route[stage];
  return null;
}

export function estimateCost(usage, price) {
  if (!usage || !price) return null;
  const { input, output, cacheRead = 0, cacheWrite = 0, reasoning = 0 } = usage;
  if (![input, output, cacheRead, cacheWrite, reasoning].every(nonnegative) ||
      reasoning > output || cacheRead + cacheWrite > input || input > price.maxStandardInput ||
      (cacheWrite > 0 && price.cacheWrite === null)) return null;
  const terms = [[input - cacheRead - cacheWrite, price.input], [cacheRead, price.cacheRead],
    [cacheWrite, price.cacheWrite ?? 0], [output, price.output]];
  // Provider output already includes reasoning tokens. Use integer pricing and round up in microdollars.
  const micros = terms.reduce((total, [count, rate]) => total + BigInt(count) * BigInt(rate), 0n);
  const cost = Number((micros + 999_999n) / 1_000_000n);
  return Number.isSafeInteger(cost) ? cost : null;
}

const list = (maxItems, maxLength) => ({ type: 'array', maxItems, items: { type: 'string', maxLength } });

export const planSchema = {
  type: 'object', additionalProperties: false, required: ['summary', 'files', 'steps', 'tests', 'risks'],
  properties: {
    summary: { type: 'string', maxLength: 600 }, files: list(12, 200),
    steps: list(8, 280), tests: list(8, 240), risks: list(6, 240)
  }
};

export function validatePlan(value, ticket) {
  const keys = planSchema.required;
  if (!value || typeof value !== 'object' || Object.keys(value).length !== keys.length) throw new Error('PLAN_SCHEMA');
  for (const key of keys) {
    const rule = planSchema.properties[key];
    const data = value[key];
    const validText = (text, limit) => typeof text === 'string' && text.trim() && text.length <= limit && !text.includes('\0');
    if (rule.type === 'string' ? !validText(data, rule.maxLength) :
      !Array.isArray(data) || data.length > rule.maxItems || data.some(item => !validText(item, rule.items.maxLength))) {
      throw new Error('PLAN_SCHEMA');
    }
  }
  if (!value.files.length || !value.steps.length || !value.tests.length) throw new Error('PLAN_SCHEMA');
  if (value.files.some(path => !allowedPath(path) || !matchesTicketScope(path, ticket))) throw new Error('PLAN_SCOPE');
  return value;
}
