import { allowedPath, matchesTicketScope } from './ticket.mjs';

export { selectRoute, stageFor, validatePolicy } from './model-policy.mjs';

const nonnegative = value => Number.isSafeInteger(value) && value >= 0;

export function estimateCost(usage, price) {
  if (!usage || !price) return null;
  const { input, output, cacheRead = 0, cacheWrite = 0, reasoning = 0 } = usage;
  if (![input, output, cacheRead, cacheWrite, reasoning].every(nonnegative) ||
      (price.reasoning !== 'separate' && reasoning > output) || cacheRead + cacheWrite > input || input > price.maxStandardInput ||
      (cacheWrite > 0 && price.cacheWrite === null)) return null;
  const terms = [[input - cacheRead - cacheWrite, price.input], [cacheRead, price.cacheRead],
    [cacheWrite, price.cacheWrite ?? 0], [output, price.output],
    [price.reasoning === 'separate' ? reasoning : 0, price.reasoningRate ?? price.output]];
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
