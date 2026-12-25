import { createServer } from 'node:http';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { normalizeUsage, providerRequest, reasoningFields } from './providers.mjs';
import { geminiInputWindow } from './gemini-input-window.mjs';

const maxBytes = 4_000_000;
export const relayKey = 'agentship-loopback';

async function jsonBody(request) {
  const chunks = [];
  let length = 0;
  for await (const chunk of request) {
    length += chunk.length;
    if (length > maxBytes) throw new Error('REQUEST_SIZE');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString());
}

// The OpenAI-compatible SDK can drop Gemini's extra_content when replaying a
// tool call. Keep the opaque fields for this relay only, never in the run artifacts.
function rememberCalls(choice, parts, signatures) {
  const calls = (choice?.delta ?? choice?.message)?.tool_calls;
  if (!Array.isArray(calls)) return;
  for (const [position, call] of calls.entries()) {
    const index = call.index ?? position;
    const part = parts.get(index) ?? {};
    part.id = call.id || part.id;
    part.name = call.function?.name || part.name;
    part.signature = call.extra_content?.google?.thought_signature || part.signature;
    parts.set(index, part);
    if (part.id && part.name && typeof part.signature === 'string') {
      signatures.set(part.id, { name: part.name, signature: part.signature });
    }
  }
}

function restoreCalls(messages, signatures) {
  for (const message of messages) {
    if (message?.role !== 'assistant' || !Array.isArray(message.tool_calls)) continue;
    for (const call of message.tool_calls) {
      const saved = signatures.get(call.id);
      if (!saved || call.function?.name !== saved.name || call.extra_content?.google?.thought_signature) continue;
      call.extra_content ??= {};
      call.extra_content.google ??= {};
      call.extra_content.google.thought_signature = saved.signature;
    }
  }
}

function usageStream(contentType, provider, model, signatures, finish) {
  const parts = new Map();
  const decoder = new TextDecoder();
  const streaming = contentType.includes('text/event-stream');
  let pending = '';
  let usage = null;
  function inspect(text) {
    try {
      const frame = JSON.parse(text);
      if (signatures) rememberCalls(frame?.choices?.[0], parts, signatures);
      const found = normalizeUsage(provider.protocol, frame.usage, model.capabilities.usage);
      if (found) usage = found;
    } catch {
      // A stream also contains control events and delivery markers.
    }
  }
  return new Transform({
    transform(chunk, _encoding, done) {
      pending += decoder.decode(chunk, { stream: true });
      if (streaming) {
        const lines = pending.split('\n');
        pending = lines.pop();
        for (const line of lines) if (line.startsWith('data:')) inspect(line.slice(5));
      }
      if (pending.length > maxBytes) return done(new Error('RESPONSE_SIZE'));
      done(null, chunk);
    },
    flush(done) {
      pending += decoder.decode();
      if (streaming && pending.startsWith('data:')) inspect(pending.slice(5));
      if (!streaming) inspect(pending);
      finish(usage);
      done();
    }
  });
}

export function createModelRelay({ provider, model, stage, key, transport, signal }) {
  const signatures = provider.kind === 'gemini' ? new Map() : null;
  const reserve = signatures && stage.provider === 'gemini-free' ? geminiInputWindow() : null;
  let requests = 0;
  let priced = 0;
  let failure = null;
  const total = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0 };
  const server = createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/v1/chat/completions' ||
        req.headers.authorization !== `Bearer ${relayKey}`) {
      res.writeHead(404).end();
      return;
    }
    try {
      const provided = await jsonBody(req);
      if (provided?.model !== model.id || !Array.isArray(provided.messages)) {
        res.writeHead(400).end();
        return;
      }
      if (signatures) restoreCalls(provided.messages, signatures);
      const body = { model: model.id, messages: provided.messages, ...reasoningFields(provider, model, stage.effort) };
      for (const field of ['stream', 'tools', 'tool_choice', 'temperature', 'top_p', 'max_tokens', 'max_completion_tokens']) {
        if (provided[field] !== undefined) body[field] = provided[field];
      }
      if (body.stream && model.capabilities.streamUsage === true) body.stream_options = { include_usage: true };
      let slot;
      if (reserve) {
        const bytes = Buffer.byteLength(JSON.stringify(body));
        // Recheck after waking since another waiting request may have started.
        while (failure !== 'MODEL_HTTP_429') {
          if (res.destroyed) return;
          signal?.throwIfAborted();
          slot = reserve(performance.now(), bytes);
          if (!slot.wait) break;
          await delay(Math.ceil(slot.wait), undefined, { signal });
        }
      }
      if (signatures && failure === 'MODEL_HTTP_429') {
        res.writeHead(429).end();
        return;
      }
      requests++;
      const response = await providerRequest(provider, 'chat/completions', key, { body, fetch: transport, signal });
      // Error bodies may contain account details. Only the status is relevant to the CLI.
      if (!response.ok || !response.body) {
        failure = response.status === 404 ? 'MODEL_NOT_FOUND' :
          [401, 403].includes(response.status) ? 'MODEL_AUTH_DENIED' : `MODEL_HTTP_${response.status}`;
        res.writeHead(response.ok ? 502 : response.status, { 'content-type': 'application/json' })
          .end(JSON.stringify({ error: { message: 'Selected provider rejected the request' } }));
        return;
      }
      const contentType = response.headers.get('content-type') ?? 'application/json';
      res.writeHead(response.status, { 'content-type': contentType });
      await pipeline(Readable.fromWeb(response.body), usageStream(contentType, provider, model, signatures, usage => {
        slot?.observe(usage?.input);
        if (!usage || usage.input > model.price.maxStandardInput) return;
        for (const name of Object.keys(total)) total[name] += usage[name];
        priced++;
      }), res);
    } catch {
      failure = 'MODEL_RELAY_FAILED';
      if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' }).end('{"error":{"message":"Provider relay failed"}}');
      else res.destroy();
    }
  });
  return { server, failure: () => failure, usage: () => requests > 0 && priced === requests ? total : null };
}
