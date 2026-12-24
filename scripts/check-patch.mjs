import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { allowedPath, hash, matchesTicketScope, policy, validSha } from './ticket.mjs';

export const git = (cwd, ...args) => execFileSync('git', args, {
  cwd, encoding: 'utf8', maxBuffer: 2_000_000, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, LC_ALL: 'C' }
});

// Only the final whitespace check can produce this error. Direct application
// and publication stay strict, even when the candidate digest matches.
export class PatchWhitespaceError extends Error {
  constructor(digest, files, diagnostics) {
    super('Patch contains whitespace errors');
    const summary = diagnostics.join('\n');
    this.result = {
      status: 'FAILED', failure: 'QUALITY', gate: 'whitespace', exitCode: 1,
      digest, files, signature: hash('whitespace\n' + summary),
      log: 'Fix only the reported whitespace without changing behavior.\n' + summary.slice(0, 3900)
    };
  }
}

function checkWhitespace(cwd, digest, files) {
  try {
    git(cwd, 'diff', '--cached', '--check', '--no-color');
  } catch (error) {
    if (error.status !== 2 || error.signal || error.stderr || !error.stdout) throw error;
    // Git also reports conflict markers here. Trust only recognized diagnostic
    // headers for checked files. Never send the echoed source lines to repair.
    const headers = error.stdout.split(/\r?\n/).filter(line => line && !line.startsWith('+'));
    const whitespace = /^([^:]+):[1-9]\d*: (?:trailing whitespace(?:, space before tab in indent)?|space before tab in indent|new blank line at EOF)\.$/;
    if (!headers.length || !headers.every(line => files.includes(whitespace.exec(line)?.[1]))) throw error;
    throw new PatchWhitespaceError(digest, files, headers);
  }
}

export function applyCandidate({ cwd, patchPath, ticket, scope = policy.scope }) {
  if (!validSha(ticket.baseSha) || git(cwd, 'rev-parse', 'HEAD').trim() !== ticket.baseSha ||
      git(cwd, 'status', '--porcelain', '-z')) throw new Error('Untrusted or dirty patch base');
  if (ticket.risk !== 'product' || !ticket.allowedScope.length) throw new Error('Ticket scope blocked');
  if (statSync(patchPath).size > scope.maxBytes) throw new Error('Invalid patch size');
  const patch = readFileSync(patchPath);
  const digest = hash(patch);
  if (patch.length === 0) return { status: 'NO_CHANGE', digest, files: [] };
  if (patch.length > scope.maxBytes || patch.includes(0)) throw new Error('Invalid patch size or format');
  git(cwd, 'apply', '--check', '--index', '--', patchPath);
  git(cwd, 'apply', '--index', '--', patchPath);
  // Disabling rename detection checks both the source deletion and destination addition.
  const fields = git(cwd, 'diff', '--cached', '--raw', '--no-abbrev', '--no-renames', '-z').split('\0');
  const files = [];
  for (let index = 0; index < fields.length - 1; index += 2) {
    const metadata = fields[index];
    const path = fields[index + 1];
    const match = /^:(000000|100644) (000000|100644) [a-f0-9]{40} [a-f0-9]{40} ([AMD])$/.exec(metadata);
    if (!match || !allowedPath(path, scope) || !matchesTicketScope(path, ticket) ||
        (match[3] === 'D' && !scope.allowDelete)) throw new Error('Patch path, operation or mode blocked');
    if (match[3] !== 'D') {
      const contents = readFileSync(join(cwd, path));
      if (contents.length > 100_000 || contents.includes(0)) throw new Error('Invalid candidate file');
      new TextDecoder('utf-8', { fatal: true }).decode(contents);
    }
    files.push(path);
  }
  if (!files.length || files.length > scope.maxFiles ||
      !git(cwd, 'diff', '--cached', '--numstat', '-z').split('\0').filter(Boolean).every(row => /^\d+\t\d+\t/.test(row))) {
    throw new Error('Empty, oversized or binary candidate');
  }
  checkWhitespace(cwd, digest, files);
  return { status: 'PATCH_OK', digest, files };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , patchPath, ticketPath] = process.argv;
  console.log(JSON.stringify(applyCandidate({ cwd: process.cwd(), patchPath,
    ticket: JSON.parse(readFileSync(ticketPath, 'utf8')) })));
}
