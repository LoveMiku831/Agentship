import { modelPolicy, presets } from '../scripts/model-policy.mjs';

export function withModel(config, kind, options = {}) {
  const alias = options.alias ?? `${kind}-fixture`;
  config.providers[kind] = kind === 'custom'
    ? { kind, protocol: 'chat', baseUrl: 'https://models.example.test/v1', secret: 'CUSTOM_FIXTURE_API_KEY', discovery: true }
    : { kind, ...presets[kind] };
  config.models[alias] = {
    provider: kind, id: options.id ?? `test-${kind}-model`, backend: options.backend ?? 'opencode',
    enabled: true, timeoutMs: 65_000,
    capabilities: { planning: true, tools: true, json: kind === 'gemini' ? 'prompt' : 'object',
      reasoning: kind === 'deepseek' ? 'deepseek' : 'none', usage: kind === 'deepseek' ? 'deepseek' : 'standard',
      streamUsage: true },
    price: { ...modelPolicy.models.cheap.price }
  };
  return alias;
}

// Keep the historical Responses/Codex routes under test even when production selects Gemini.
export function openAIPolicy() {
  const config = structuredClone(modelPolicy);
  config.defaults = { plan: 'strong-plan', code: 'cheap', repair: 'cheap', escalation: 'strong' };
  for (const [tier, route] of Object.entries(config.budget.routes)) {
    if (route.plan) route.plan.model = 'strong-plan';
    route.code.model = tier === 'complex' ? 'strong' : 'cheap';
    route.repairs.forEach((stage, index) => { stage.model = tier === 'complex' || index ? 'strong' : 'cheap'; });
  }
  return config;
}

export function mixedPolicy() {
  const config = openAIPolicy();
  const deepseek = withModel(config, 'deepseek');
  const gemini = withModel(config, 'gemini');
  config.budget.routes.medium.code = { model: deepseek, reserve: 310000 };
  config.budget.routes.medium.repairs[0] = { model: gemini, reserve: 130000 };
  return config;
}

export function legacyPolicy() {
  const normalize = ({ model, ...stage }) => ({ ...stage, tier: model.replace('-plan', '') });
  const price = model => {
    const { reasoning, ...rates } = model.price;
    return rates;
  };
  const { cheap, strong } = modelPolicy.models;
  return { version: 1, scope: modelPolicy.scope,
    models: { cheap: cheap.id, strong: strong.id, prices: { [cheap.id]: price(cheap), [strong.id]: price(strong) } },
    budget: { ...modelPolicy.budget, routes: Object.fromEntries(Object.entries(openAIPolicy().budget.routes)
      .map(([key, value]) => [key, { cap: value.cap, plan: value.plan && normalize(value.plan),
        code: normalize(value.code), repairs: value.repairs.map(normalize) }])) } };
}
