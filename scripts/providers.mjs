// Only the selected provider's profile controls request parameters and token semantics.
export function reasoningFields(provider, model, effort) {
  // DeepSeek Chat enables thinking by default. Tool conversations need an
  // explicit opt-in because reasoning replay is model and backend dependent.
  if (provider.kind === 'deepseek' && provider.protocol === 'chat' && (!effort || model.capabilities.reasoning === 'none')) {
    return { thinking: { type: 'disabled' } };
  }
  if (!effort || model.capabilities.reasoning === 'none') return {};
  const mode = model.capabilities.reasoning;
  if (provider.protocol === 'responses') return { reasoning: { effort } };
  if (mode === 'deepseek') return effort === 'none' ? { thinking: { type: 'disabled' } } :
    { thinking: { type: 'enabled' }, reasoning_effort: effort };
  if (mode === 'openrouter') return { reasoning: effort === 'none' ? { enabled: false } : { effort } };
  return { reasoning_effort: effort };
}

export function providerUrl(provider, path) {
  return new URL(`${provider.baseUrl.replace(/\/+$/, '')}/${path}`);
}

export function providerRequest(provider, path, key, options = {}) {
  if (typeof key !== 'string' || !key.trim()) throw new Error('MODEL_SECRET_MISSING');
  // Gemini's native directory is distinct from its OpenAI-compatible inference endpoint.
  if (provider.kind === 'gemini' && path === 'models' && options.body === undefined) {
    return (options.fetch ?? fetch)(new URL('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000'), {
      method: 'GET', redirect: 'error', signal: options.signal, headers: { 'x-goog-api-key': key }
    });
  }
  return (options.fetch ?? fetch)(providerUrl(provider, path), {
    method: options.body === undefined ? 'GET' : 'POST', redirect: 'error', signal: options.signal,
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
}

export function normalizeUsage(protocol, usage, profile = 'standard') {
  if (!usage || typeof usage !== 'object') return null;
  const details = protocol === 'responses' ? usage.input_tokens_details : usage.prompt_tokens_details;
  const output = protocol === 'responses' ? usage.output_tokens : usage.completion_tokens;
  const input = protocol === 'responses' ? usage.input_tokens : usage.prompt_tokens;
  const outDetails = protocol === 'responses' ? usage.output_tokens_details : usage.completion_tokens_details;
  const cacheRead = profile === 'deepseek' ? usage.prompt_cache_hit_tokens : details?.cached_tokens ?? 0;
  const cacheWrite = details?.cache_write_tokens ?? usage.cache_creation_input_tokens ?? 0;
  const reasoning = outDetails?.reasoning_tokens ?? 0;
  if (![input, output, cacheRead, cacheWrite, reasoning].every(value => Number.isSafeInteger(value) && value >= 0) ||
      cacheRead + cacheWrite > input || (profile === 'deepseek' && usage.prompt_cache_miss_tokens != null &&
        usage.prompt_cache_miss_tokens + cacheRead !== input)) return null;
  return { input, output, cacheRead, cacheWrite, reasoning };
}
