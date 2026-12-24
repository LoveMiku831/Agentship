import { hash, policy } from './ticket.mjs';

export const presets = Object.freeze({
  openai: { baseUrl: 'https://api.openai.com/v1', secret: 'OPENAI_API_KEY', protocol: 'responses', discovery: true },
  deepseek: { baseUrl: 'https://api.deepseek.com', secret: 'DEEPSEEK_API_KEY', protocol: 'chat', discovery: true },
  gemini: { baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', secret: 'GEMINI_API_KEY', protocol: 'chat', discovery: true },
  anthropic: { baseUrl: 'https://api.anthropic.com/v1', secret: 'ANTHROPIC_API_KEY', protocol: 'chat', discovery: false },
  openrouter: { baseUrl: 'https://openrouter.ai/api/v1', secret: 'OPENROUTER_API_KEY', protocol: 'chat', discovery: true }
});

const slug = /^[a-z][a-z0-9-]{0,39}$/;
const modelId = /^[a-z0-9][a-z0-9._:/-]{0,149}$/i;
const customSecret = /^CUSTOM_[A-Z0-9_]{1,50}_API_KEY$/;
const roles = ['plan', 'code', 'repair', 'escalation'];
const tiers = ['simple', 'medium', 'complex'];
const efforts = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const jsonModes = ['prompt', 'object', 'schema'];
const reasoningKinds = ['none', 'effort', 'deepseek', 'openrouter'];
const number = value => Number.isSafeInteger(value) && value >= 0;
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const known = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;
const only = (value, keys) => record(value) && Object.keys(value).every(key => keys.includes(key));
function verify(condition, message) {
  if (!condition) throw new Error(message);
}

function https(value, allowQuery = false) {
  if (typeof value !== 'string' || value.length > 500) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password && (allowQuery || !url.search) && !url.hash;
  } catch {
    return false;
  }
}

export function migratePolicy(config) {
  if (config.version !== 1) return config;
  const { models, budget } = config;
  const defaults = { plan: 'strong-plan', code: 'cheap', repair: 'cheap', escalation: 'strong' };
  function stage(value, planning = false) {
    if (value == null) return null;
    const { tier, ...rest } = value;
    return { ...rest, model: planning ? `${tier}-plan` : tier };
  }
  const migrated = Object.fromEntries(['cheap', 'strong'].map(tier => [tier, {
    provider: 'openai', id: models[tier], backend: 'codex', enabled: true, timeoutMs: 840_000,
    capabilities: { planning: true, tools: true, json: 'schema', reasoning: 'effort', usage: 'standard' },
    price: { ...models.prices[models[tier]], reasoning: 'included' }
  }]));
  return {
    ...config, version: 2,
    providers: { openai: { kind: 'openai', ...presets.openai } }, defaults,
    models: { ...migrated, ...Object.fromEntries(Object.entries(migrated).map(([id, model]) =>
      [`${id}-plan`, { ...model, backend: 'none', timeoutMs: 80_000 }])) },
    budget: { ...budget, routes: Object.fromEntries(tiers.map(tier => {
      const route = budget.routes[tier];
      return [tier, { cap: route.cap, plan: stage(route.plan, true), code: stage(route.code),
        repairs: route.repairs.map(value => stage(value)) }];
    })) }
  };
}

function validateProvider(id, provider) {
  verify(slug.test(id) && only(provider, ['kind', 'baseUrl', 'secret', 'protocol', 'discovery']) && https(provider.baseUrl) &&
    ['responses', 'chat'].includes(provider.protocol) && typeof provider.discovery === 'boolean', `Invalid provider ${id}`);
  // The free project must never resolve the general (potentially billable) Gemini key.
  if (id === 'gemini-free') {
    verify(provider.kind === 'gemini' && provider.baseUrl === presets.gemini.baseUrl &&
      provider.protocol === 'chat' && provider.secret === 'GEMINI_FREE_API_KEY', 'Invalid Gemini free project binding');
    return;
  }
  if (provider.kind === 'custom') {
    verify(provider.protocol === 'chat' && customSecret.test(provider.secret), `Invalid custom provider secret or protocol: ${id}`);
    return;
  }
  const preset = known(presets, provider.kind);
  verify(preset && preset.baseUrl === provider.baseUrl && preset.secret === provider.secret &&
    (preset.protocol === provider.protocol || provider.kind === 'openai'), `Official provider endpoint or secret mismatch: ${id}`);
}

function validateModel(alias, model, providers) {
  const provider = record(model) && known(providers, model.provider);
  verify(slug.test(alias) && provider && only(model, ['provider', 'id', 'backend', 'enabled', 'timeoutMs', 'effort', 'capabilities', 'price']) &&
    typeof model.id === 'string' && modelId.test(model.id) && typeof model.enabled === 'boolean' &&
    ['codex', 'opencode', 'none'].includes(model.backend) && number(model.timeoutMs) &&
    model.timeoutMs >= 1_000 && model.timeoutMs <= 840_000, `Invalid model ${alias}`);
  const cap = model.capabilities;
  verify(only(cap, ['planning', 'tools', 'json', 'reasoning', 'usage', 'streamUsage']) &&
    (cap.streamUsage === undefined || typeof cap.streamUsage === 'boolean') &&
    typeof cap.planning === 'boolean' && typeof cap.tools === 'boolean' &&
    jsonModes.includes(cap.json) && reasoningKinds.includes(cap.reasoning) &&
    ['standard', 'deepseek'].includes(cap.usage), `Invalid model capabilities: ${alias}`);
  verify(model.effort === undefined || (efforts.includes(model.effort) && cap.reasoning !== 'none'),
    `Unsupported reasoning effort: ${alias}`);
  verify(cap.reasoning !== 'deepseek' || (provider.kind === 'deepseek' && provider.protocol === 'chat'),
    `DeepSeek reasoning requires its official Chat endpoint: ${alias}`);
  verify(cap.reasoning !== 'openrouter' || provider.kind === 'openrouter', `OpenRouter reasoning requires OpenRouter: ${alias}`);
  verify(cap.usage !== 'deepseek' || provider.kind === 'deepseek', `DeepSeek usage requires DeepSeek: ${alias}`);
  verify(provider.protocol !== 'responses' || !['deepseek', 'openrouter'].includes(cap.reasoning),
    `Unsupported Responses reasoning profile: ${alias}`);
  verify(model.backend !== 'codex' || (provider.kind === 'openai' && provider.protocol === 'responses' && cap.tools &&
    model.timeoutMs >= 60_000 && model.timeoutMs % 60_000 === 0), `Codex requires the official OpenAI Responses endpoint and minute timeout: ${alias}`);
  verify(model.backend !== 'opencode' || (provider.protocol === 'chat' && cap.tools), `OpenCode requires Chat Completions and tools: ${alias}`);
  if (!model.enabled && model.price == null) return;
  const price = model.price;
  verify(only(price, ['input', 'output', 'cacheRead', 'cacheWrite', 'maxStandardInput', 'reasoning',
    'reasoningRate', 'source', 'verified']) && [price.input, price.output, price.cacheRead, price.maxStandardInput].every(number) &&
    price.input > 0 && price.output > 0 && price.maxStandardInput > 0 &&
    (price.cacheWrite === null || number(price.cacheWrite)) && ['included', 'separate'].includes(price.reasoning) &&
    (price.reasoningRate === undefined || number(price.reasoningRate)) &&
    https(price.source, true) && /^\d{4}-\d{2}-\d{2}$/.test(price.verified), `Unpriced or invalid model price: ${alias}`);
}

export function resolveStage(config, stage, role) {
  if (!stage) return null;
  const key = stage.model ?? config.defaults[role];
  const model = known(config.models, key);
  const provider = model && known(config.providers, model.provider);
  verify(model?.enabled && provider, `Missing or disabled ${role} model: ${key}`);
  verify(role === 'plan' ? model.capabilities.planning && model.timeoutMs <= 180_000 : model.backend !== 'none',
    `Model cannot execute ${role}: ${key}`);
  const effort = stage.effort ?? model.effort ?? '';
  verify(!effort || (efforts.includes(effort) && model.capabilities.reasoning !== 'none'),
    `Unsupported ${role} effort: ${key}`);
  return {
    key, model: model.id, provider: model.provider, backend: model.backend, effort,
    timeoutMs: model.timeoutMs, reserve: stage.reserve
  };
}

export function validatePolicy(input) {
  const config = migratePolicy(input);
  const { version, models, providers, defaults, budget } = config;
  verify(version === 2 && only(config, ['version', 'scope', 'models', 'providers', 'defaults', 'budget']) &&
    only(config.scope, ['files', 'directories', 'extensions', 'allowDelete', 'maxBytes', 'maxFiles']) &&
    ['files', 'directories', 'extensions'].every(key => Array.isArray(config.scope[key]) &&
      config.scope[key].every(value => typeof value === 'string' && /^[a-z0-9_.\/-]+$/i.test(value))) &&
    typeof config.scope.allowDelete === 'boolean' && number(config.scope.maxBytes) && config.scope.maxBytes > 0 &&
    number(config.scope.maxFiles) && config.scope.maxFiles > 0 && record(models) && record(providers) &&
    only(defaults, roles) && only(budget, ['limit', 'warning', 'routes']) && only(budget.routes, tiers),
  'Invalid model policy structure');
  for (const [id, provider] of Object.entries(providers)) validateProvider(id, provider);
  for (const [alias, model] of Object.entries(models)) validateModel(alias, model, providers);
  // An explicit null removes a default role when each active route supplies an override.
  for (const role of roles) {
    if (defaults[role] != null) resolveStage(config, { model: defaults[role] }, role);
  }
  verify(number(budget.limit) && budget.limit > 0 && number(budget.warning) && budget.warning > 0 &&
    budget.warning <= budget.limit, 'Invalid budget policy');
  for (const tier of tiers) {
    const route = known(budget.routes, tier);
    verify(only(route, ['plan', 'code', 'repairs', 'cap']) && record(route.code) && number(route.cap) && route.cap > 0 && route.cap <= budget.limit &&
      Array.isArray(route.repairs) && route.repairs.length <= 2 && (tier === 'simple' ? route.plan === null : record(route.plan)),
      `Invalid ${tier} route`);
    const values = [[route.code, 'code'], ...(route.plan ? [[route.plan, 'plan']] : []),
      ...route.repairs.map((value, index) => [value, index === 0 ? 'repair' : 'escalation'])];
    let total = 0;
    for (const [stage, role] of values) {
      verify(only(stage, ['model', 'effort', 'reserve']) && number(stage.reserve) && stage.reserve > 0, `Invalid ${tier} ${role} reservation`);
      resolveStage(config, stage, role);
      total += stage.reserve;
    }
    verify(Number.isSafeInteger(total) && total <= route.cap, `Reservations exceed ${tier} budget`);
  }
  return config;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (record(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
  return value;
}

export const modelPolicy = validatePolicy(policy);
export const policyFingerprint = config => hash(JSON.stringify(canonical(validatePolicy(config))));
export const activePolicyFingerprint = policyFingerprint(modelPolicy);

export function modelSettings(stage, config = modelPolicy) {
  const model = known(config.models, stage?.key);
  const provider = model && known(config.providers, model.provider);
  verify(model?.enabled && model.id === stage.model && model.provider === stage.provider &&
    model.backend === stage.backend && model.timeoutMs === stage.timeoutMs && provider, 'STAGE_POLICY_MISMATCH');
  return { provider, model };
}

export function selectRoute(ticket, input = modelPolicy) {
  const config = input === modelPolicy ? modelPolicy : validatePolicy(input);
  if (ticket.risk !== 'product' || !ticket.allowedScope.length) return { status: 'NEEDS_REVIEW' };
  const rule = known(config.budget.routes, ticket.complexity) ?? config.budget.routes.medium;
  return { status: 'READY', cap: rule.cap,
    plan: resolveStage(config, rule.plan, 'plan'), code: resolveStage(config, rule.code, 'code'),
    repairs: rule.repairs.map((stage, index) => resolveStage(config, stage, index === 0 ? 'repair' : 'escalation')) };
}

export function stageFor(ticket, stage, attempt, config = modelPolicy) {
  const route = selectRoute(ticket, config);
  if (route.status !== 'READY') return null;
  if (stage === 'repair') return route.repairs[attempt - 1] ?? null;
  return attempt === 1 && (stage === 'plan' || stage === 'code') ? route[stage] : null;
}
