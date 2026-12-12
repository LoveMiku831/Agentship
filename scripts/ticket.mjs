import { createHash } from 'node:crypto';
import configuration from '../config/policy.json' with { type: 'json' };

export const policy = configuration;
export const hash = value => createHash('sha256').update(value).digest('hex');
export const validSha = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
export const validJobId = value => typeof value === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(value);

export function allowedPath(path, scope = policy.scope) {
  if (!/^[A-Za-z0-9_][A-Za-z0-9_./-]*$/.test(path)) return false;
  if (path.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.') ||
      /^(agents(?:\.override)?\.md|package(?:-lock)?\.json)$/i.test(part) ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part))) return false;
  return scope.extensions.some(suffix => path.endsWith(suffix)) &&
    (scope.files.includes(path) || scope.directories.some(dir => path.startsWith(dir)));
}

function field(value, limit, name) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit || /[\0\r]/.test(value)) {
    throw new Error(`Invalid ${name}`);
  }
  return value.trim().normalize('NFC');
}

export function normalizeTicket(input, scope = policy.scope) {
  const { jobId, source, baseSha } = input;
  if (!validJobId(jobId) || !['linear', 'manual'].includes(source) || (baseSha != null && !validSha(baseSha))) {
    throw new Error('Invalid ticket identity or base');
  }
  const title = field(input.title, 180, 'title');
  const description = field(input.description?.replaceAll('\r\n', '\n'), 6000, 'description');
  const criteria = typeof input.acceptance === 'string'
    ? input.acceptance.split(/\r?\n/).map(line => line.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean)
    : input.acceptance;
  if (!Array.isArray(criteria) || !criteria.length || criteria.length > 12) throw new Error('Invalid acceptance');
  const acceptance = criteria.map(line => field(line, 400, 'criterion'));
  const defaults = [...scope.files, ...scope.directories];
  const requested = input.allowedScope ?? defaults;
  if (!Array.isArray(requested) || !requested.length || requested.length > 40 ||
      requested.some(path => typeof path !== 'string' || path.length > 240)) throw new Error('Invalid scope');
  const allowedScope = [...new Set(requested.filter(path => defaults.includes(path) || allowedPath(path, scope)))].sort();
  const sensitive = requested.some(path => !allowedScope.includes(path)) ||
    /\b(credentials?|secrets?|authorization|authentication|payments?|stripe|production data|github actions|database migration)\b|鉴权|支付|凭据|生产数据|数据库迁移/i
      .test(`${title}\n${description}\n${acceptance.join('\n')}`);
  const complexity = ['simple', 'medium', 'complex'].includes(input.complexity) ? input.complexity : 'medium';
  const revisionHash = hash(JSON.stringify([title, description, acceptance, allowedScope]));
  return {
    jobId, source, issueId: source === 'linear' ? field(input.issueId, 80, 'issue ID') : null,
    identifier: field(input.identifier ?? jobId, 80, 'identifier'), title, description, acceptance,
    allowedScope, revisionHash, complexity, risk: sensitive ? 'sensitive' : 'product', baseSha: baseSha ?? null
  };
}

export function matchesTicketScope(path, ticket) {
  return ticket.allowedScope.some(candidate => candidate.endsWith('/') ? path.startsWith(candidate) : path === candidate);
}
