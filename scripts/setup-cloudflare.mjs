import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { deploymentOrigin } from './deploy.mjs';

const option = process.argv[2] ?? '--dry-run';
if (!['--dry-run', '--apply'].includes(option) || process.argv.length > 3) throw new Error('Use --dry-run or --apply');
const workspace = dirname(dirname(fileURLToPath(import.meta.url)));
const service = join(workspace, 'services/dispatcher');
const config = JSON.parse(readFileSync(join(service, 'wrangler.jsonc'), 'utf8'));
const env = process.env;
const name = env.AGENTSHIP_WORKER_NAME || config.name;
const database = env.AGENTSHIP_D1_DATABASE_NAME || config.d1_databases[0].database_name;
const id = env.AGENTSHIP_D1_DATABASE_ID;
const page = env.AGENTSHIP_PAGES_PROJECT || 'microlearn';
const safeName = /^[a-z0-9][a-z0-9-]{0,62}$/;
if (![name, database, page].every(value => safeName.test(value))) throw new Error('Invalid Cloudflare resource name');
if (option === '--dry-run') {
  console.log([
    `Worker: ${name}`, `D1: ${database} (${id || 'ID required'})`, `Pages Direct Upload project: ${page}`,
    'Discover with npx wrangler d1 list and npx wrangler pages project list.',
    `If absent: npx wrangler d1 create ${database}`,
    `If absent: npx wrangler pages project create ${page} --production-branch main`,
    'Configure runtime secrets before enabling Linear or live Actions. Use --apply only for the selected authorized account.'
  ].join('\n'));
} else {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id ?? '') || id === config.d1_databases[0].database_id ||
      !/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID ?? '')) throw new Error('Explicit D1 and Cloudflare account IDs required');
  config.name = name;
  config.account_id = env.CLOUDFLARE_ACCOUNT_ID;
  config.main = '../src/index.ts';
  delete config.$schema;
  config.d1_databases[0] = { binding: 'DB', database_name: database, database_id: id, migrations_dir: '../migrations' };
  for (const key of Object.keys(config.vars)) {
    if (key.startsWith('LINEAR_') && env[key]) config.vars[key] = env[key];
  }
  if (env.AGENTSHIP_PAGES_URL) config.vars.AGENTSHIP_PAGES_URL = deploymentOrigin(env.AGENTSHIP_PAGES_URL);
  const folder = join(service, '.wrangler');
  mkdirSync(folder, { recursive: true });
  const target = join(folder, 'production.json');
  writeFileSync(target, JSON.stringify(config, null, 2) + '\n');
  const wrangler = join(workspace, 'node_modules/wrangler/bin/wrangler.js');
  const execute = args => execFileSync(process.execPath, [wrangler, ...args, '--config', target], { cwd: service, stdio: 'inherit' });
  execute(['d1', 'migrations', 'apply', 'DB', '--remote']);
  execute(['deploy']);
}
