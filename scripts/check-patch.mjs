import { execFileSync } from 'node:child_process';
import { lstatSync } from 'node:fs';

// Run on a clean trusted checkout after git apply --index.
// Allow edits only to three existing text files; deny deletes, additions and mode changes.
const allowed = new Set(['app/greeting.mjs', 'app/index.html', 'test/greeting.test.mjs']);
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const rows = git('diff', '--cached', '--name-status', '--no-renames', '-z').split('\0').filter(Boolean);
if (!rows.length || rows.length % 2) throw new Error('Empty or invalid patch');
for (let i = 0; i < rows.length; i += 2) {
  const [status, path] = rows.slice(i, i + 2);
  if (status !== 'M' || !allowed.has(path)) throw new Error(`Blocked: ${status} ${path}`);
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 100_000) throw new Error(`Invalid file: ${path}`);
}
if (git('diff', '--cached', '--summary').trim()) throw new Error('File mode or structural change blocked');
if (git('diff', '--cached', '--numstat').split('\n').some(line => line.startsWith('-\t'))) throw new Error('Binary change blocked');
git('diff', '--cached', '--check');
console.log('Patch scope verified.');
