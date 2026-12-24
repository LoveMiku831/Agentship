import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { modelPolicy, modelSettings, policyFingerprint, presets, selectRoute, validatePolicy } from './model-policy.mjs';
import { providerRequest } from './providers.mjs';

const path = fileURLToPath(new URL('../config/policy.json', import.meta.url));
const tiers = ['simple', 'medium', 'complex'];
const roles = ['plan', 'code', 'repair', 'escalation'];

function showRoutes(config) {
  return Object.fromEntries(tiers.map(complexity => {
    const route = selectRoute({ complexity, risk: 'product', allowedScope: ['apps/microlearn/src/'] }, config);
    const view = (stage, backend = stage?.backend) => stage && {
      provider: stage.provider, model: stage.model, backend, timeoutMs: stage.timeoutMs,
      reasoningEffort: stage.effort || null, reserveMicrousd: stage.reserve,
      secret: modelSettings(stage, config).provider.secret
    };
    return [complexity, { plan: view(route.plan, 'http'), code: view(route.code),
      repair: view(route.repairs[0]), escalation: view(route.repairs[1]), capMicrousd: route.cap }];
  }));
}

export function activeModelSecrets(config = modelPolicy) {
  return [...new Set(Object.values(showRoutes(config)).flatMap(route => roles
    .map(role => route[role]?.secret).filter(Boolean)))].sort();
}

function save(config) {
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temp, JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

function dollars(value) {
  if (!/^\d{1,8}(?:\.\d{1,6})?$/.test(value)) throw new Error('Provide a non-negative USD amount with at most six decimals');
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 1_000_000 + Number(fraction.padEnd(6, '0'));
}

function select(value, options, name) {
  if (!options.includes(value)) throw new Error(`Invalid ${name}`);
  return value;
}

async function interactive() {
  if (!process.stdin.isTTY) throw new Error('Interactive setup needs a terminal. Use setup:models -- --file <policy.json> [--write]');
  const dialog = createInterface({ input: process.stdin, output: process.stdout });
  const ask = async text => (await dialog.question(`${text} > `)).trim();
  const draft = structuredClone(modelPolicy);
  try {
    const kind = select(await ask('Provider (openai/deepseek/gemini/anthropic/openrouter/custom)'), [...Object.keys(presets), 'custom'], 'provider');
    const providerId = await ask(`Provider ID [${kind}]`) || kind;
    const custom = kind === 'custom';
    const provider = custom ? {
      kind, baseUrl: await ask('Trusted HTTPS API base URL'), secret: await ask('Secret name CUSTOM_<NAME>_API_KEY'),
      protocol: 'chat', discovery: (await ask('Provider supports GET /models? [y/N]')) === 'y'
    } : { kind, ...presets[kind] };
    if (!custom && kind === 'openai') {
      provider.protocol = select(await ask('OpenAI protocol [responses]/chat') || 'responses', ['responses', 'chat'], 'protocol');
    }
    if (Object.hasOwn(draft.providers, providerId) && JSON.stringify(draft.providers[providerId]) !== JSON.stringify(provider)) {
      const old = draft.providers[providerId];
      if (Object.keys(provider).some(key => old[key] !== provider[key])) throw new Error('Choose a new ID to keep the existing provider endpoint and credential binding');
    }
    draft.providers[providerId] = provider;
    const alias = await ask('Model alias (for example main-planner)');
    const modelId = await ask('API model ID (models:list --provider discovers IDs when supported)');
    const enabled = (await ask('Enable this model? [Y/n]')) !== 'n';
    const selected = enabled ? (await ask('Roles, comma separated (plan,code,repair,escalation)')).split(',').map(item => item.trim()).filter(Boolean) : [];
    for (const role of selected) select(role, roles, 'role');
    const coding = selected.some(role => role !== 'plan');
    const planning = selected.includes('plan') || (!coding && (await ask('Supports planning? [Y/n]')) !== 'n');
    const tools = coding || (await ask('Supports tool calls for coding? [y/N]')) === 'y';
    const backend = tools
      ? select(await ask('Compatible backend (codex/opencode/none)') || 'none', ['codex', 'opencode', 'none'], 'backend')
      : 'none';
    const json = planning
      ? select(await ask('JSON mode (prompt/object/schema) [prompt]') || 'prompt', ['prompt', 'object', 'schema'], 'JSON mode')
      : 'prompt';
    const reasoning = select(await ask('Reasoning profile (none/effort/deepseek/openrouter) [none]') || 'none',
      ['none', 'effort', 'deepseek', 'openrouter'], 'reasoning');
    const effort = reasoning === 'none' ? '' : await ask('Provider-supported effort (empty keeps the provider default)');
    const defaultTimeout = coding ? (planning ? 120 : 600) : 80;
    const timeoutMs = Number(await ask(`Timeout seconds [${defaultTimeout}]`) || defaultTimeout) * 1000;
    const streamUsage = backend === 'opencode' && (await ask('Chat streaming supports include_usage? [y/N]')) === 'y';
    const price = enabled ? {
      input: dollars(await ask('Standard input USD per 1M tokens')),
      output: dollars(await ask('Output USD per 1M tokens')),
      cacheRead: dollars(await ask('Cached input USD per 1M tokens')),
      cacheWrite: null,
      maxStandardInput: Number(await ask('Maximum input tokens at these rates')),
      reasoning: select(await ask('Reasoning already included in output? [included]/separate') || 'included',
        ['included', 'separate'], 'reasoning pricing'),
      source: await ask('Official pricing HTTPS link'), verified: await ask('Pricing verification date YYYY-MM-DD')
    } : null;
    if (price) {
      const cacheWrite = await ask('Cache write USD per 1M tokens (empty if unsupported)');
      if (cacheWrite) price.cacheWrite = dollars(cacheWrite);
      if (price.reasoning === 'separate') {
        const rate = await ask('Reasoning USD per 1M tokens (empty for output price)');
        if (rate) price.reasoningRate = dollars(rate);
      }
    }
    draft.models[alias] = { provider: providerId, id: modelId, backend, enabled, timeoutMs, ...(effort ? { effort } : {}),
      capabilities: { planning, tools, json, reasoning, usage: kind === 'deepseek' ? 'deepseek' : 'standard', streamUsage }, price };
    if (selected.length) {
      const scope = await ask('Tiers to update (all/simple/medium/complex, comma separated) [all]') || 'all';
      const targets = scope === 'all' ? tiers : scope.split(',').map(tier => select(tier.trim(), tiers, 'tier'));
      for (const role of selected) {
        if (scope === 'all') draft.defaults[role] = alias;
        for (const tier of targets) {
          const route = draft.budget.routes[tier];
          const stage = role === 'code' ? route.code : role === 'plan' ? route.plan : route.repairs[role === 'repair' ? 0 : 1];
          if (!stage) continue;
          delete stage.effort;
          if (scope === 'all') delete stage.model;
          else stage.model = alias;
        }
      }
    }
    const warning = await ask('Monthly warning in USD (empty keeps current)');
    const limit = await ask('Monthly stop in USD (empty keeps current)');
    if (warning) draft.budget.warning = dollars(warning);
    if (limit) draft.budget.limit = dollars(limit);
    const checked = validatePolicy(draft);
    console.log(JSON.stringify({ routes: showRoutes(checked), monthlyBudget: {
      warningMicrousd: checked.budget.warning, limitMicrousd: checked.budget.limit
    }, hash: policyFingerprint(checked) }, null, 2));
    if ((await ask('Save reviewed configuration? [y/N]')) === 'y') save(checked);
  } finally {
    dialog.close();
  }
}

async function staticCheck(args) {
  if (args.length === 2 && args.includes('--probe') && args.includes('--allow-paid')) {
    // A paid probe is a normal live task. The same Worker ledger authorizes every stage.
    const result = spawnSync(process.execPath, [fileURLToPath(new URL('./smoke-live.mjs', import.meta.url)),
      '--case', 'manual-plan', '--execute'], { stdio: 'inherit' });
    if (result.error || result.status !== 0) throw new Error('Budgeted live probe could not be dispatched');
    return;
  }
  if (args.length && (args.length !== 1 || args[0] !== '--static')) throw new Error('Use --static or explicitly --probe --allow-paid');
  const checks = activeModelSecrets().map(secret => ({ secret, presentInEnvironment: Boolean(process.env[secret]?.trim()) }));
  console.log(JSON.stringify({ policyVersion: modelPolicy.version, hash: policyFingerprint(modelPolicy),
    routes: showRoutes(modelPolicy), verification: 'static only', checks }, null, 2));
  if (!args.length && checks.some(check => !check.presentInEnvironment)) {
    console.error('MODEL_SECRET_MISSING: local values absent. Use setup:check to verify repository Secret names.');
    process.exitCode = 1;
  }
}

async function listModels(args) {
  if (!args.length) {
    console.log(JSON.stringify({ models: Object.entries(modelPolicy.models).map(([alias, model]) =>
      ({ alias, provider: model.provider, id: model.id, backend: model.backend, enabled: model.enabled })),
    routes: showRoutes(modelPolicy) }, null, 2));
    return;
  }
  if (args.length !== 2 || args[0] !== '--provider' || !Object.hasOwn(modelPolicy.providers, args[1])) throw new Error('Use --provider <configured ID>');
  const provider = modelPolicy.providers[args[1]];
  if (!provider.discovery) {
    console.log('Model discovery is disabled for this provider. Use its official model ID.');
    return;
  }
  const key = process.env[provider.secret];
  if (!key) throw new Error(`MODEL_SECRET_MISSING: ${provider.secret}`);
  const response = await providerRequest(provider, 'models', key, { signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error(`MODEL_DISCOVERY_HTTP_${response.status}`);
  const result = await response.json();
  const models = provider.kind === 'gemini' ? result.models : result.data;
  if (!Array.isArray(models)) throw new Error('MODEL_DISCOVERY_FORMAT');
  const ids = models.map(model => provider.kind === 'gemini' ? model?.name?.replace(/^models\//, '') : model?.id)
    .filter(id => typeof id === 'string' && /^[a-z0-9][a-z0-9._:/-]{0,149}$/i.test(id));
  console.log(JSON.stringify({ provider: args[1], models: [...new Set(ids)].sort(),
    verification: 'catalog access only, inference and coding capability unverified' }, null, 2));
}

export async function main([command, ...args]) {
  if (command === 'list') return listModels(args);
  if (command === 'check') return staticCheck(args);
  if (command !== 'setup') throw new Error('Use setup, list or check');
  if (!args.length) return interactive();
  if (args[0] !== '--file' || !args[1] || (args.length !== 2 && (args.length !== 3 || args[2] !== '--write'))) {
    throw new Error('Use --file <policy.json> [--write]');
  }
  const config = validatePolicy(JSON.parse(readFileSync(args[1], 'utf8')));
  console.log(JSON.stringify({ version: config.version, routes: showRoutes(config), hash: policyFingerprint(config), saved: args.length === 3 }, null, 2));
  if (args.length === 3) save(config);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    const message = /^(Invalid|Missing|Unsupported|Unpriced|Codex requires|OpenCode requires|Official provider|Reservations exceed|Provide a |Choose a |Use |Interactive|MODEL_|Budgeted)/.test(error.message);
    console.error(message ? error.message : 'Model configuration or provider request failed');
    process.exitCode = 1;
  }
}
