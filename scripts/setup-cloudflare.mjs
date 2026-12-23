import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { deploymentOrigin } from './deploy.mjs';

const workspace = dirname(dirname(fileURLToPath(import.meta.url)));
const service = join(workspace, 'services/dispatcher');
const defaults = JSON.parse(readFileSync(join(service, 'wrangler.jsonc'), 'utf8'));
const safeName = /^[a-z0-9][a-z0-9-]{0,62}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

function resources(env) {
  const name = env.AGENTSHIP_WORKER_NAME || defaults.name;
  const database = env.AGENTSHIP_D1_DATABASE_NAME || defaults.d1_databases[0].database_name;
  const page = env.AGENTSHIP_PAGES_PROJECT || 'agentship-microlearn';
  if (![name, database, page].every(value => safeName.test(value))) throw new Error('Invalid Cloudflare resource name');
  return { name, database, page };
}

export function productionConfig(env) {
  const config = structuredClone(defaults);
  const { name, database } = resources(env);
  const id = env.AGENTSHIP_D1_DATABASE_ID;
  if (!uuid.test(id ?? '') || id === defaults.d1_databases[0].database_id ||
      !/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID ?? '')) throw new Error('Explicit D1 and Cloudflare account IDs required');
  config.name = name;
  config.account_id = env.CLOUDFLARE_ACCOUNT_ID;
  config.main = '../src/index.ts';
  delete config.$schema;
  config.d1_databases[0] = { binding: 'DB', database_name: database, database_id: id, migrations_dir: '../migrations' };
  const required = ['LINEAR_TEAM_ID', 'LINEAR_PROJECT_ID', 'LINEAR_READY_STATE_ID', 'LINEAR_READY_LABEL_ID'];
  for (const key of Object.keys(config.vars).filter(key => key.startsWith('LINEAR_'))) {
    if (!env[key] && !required.includes(key)) continue;
    if (!uuid.test(env[key] ?? '')) throw new Error(`Invalid or missing ${key}`);
    config.vars[key] = env[key];
  }
  const ids = Object.entries(config.vars).filter(([key, value]) => key.startsWith('LINEAR_') && value).map(([, id]) => id);
  if (new Set(ids).size !== ids.length) throw new Error('Linear IDs must be distinct');
  config.vars.AGENTSHIP_PAGES_URL = deploymentOrigin(env.AGENTSHIP_PAGES_URL);
  return config;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const option = process.argv[2] ?? '--dry-run';
  if (!['--dry-run', '--prepare', '--apply'].includes(option) || process.argv.length > 3) {
    throw new Error('Use --dry-run, --prepare or --apply');
  }
  const { name, database, page } = resources(process.env);
  if (option === '--dry-run') {
    console.log([
      `Worker: ${name}`, `D1: ${database}`, `Pages Direct Upload project: ${page}`,
      'Discover with npx wrangler d1 list and npx wrangler pages project list.',
      `If absent: npx wrangler d1 create ${database} --update-config=false`,
      `If absent: npx wrangler pages project create ${page} --production-branch main --force`,
      'Use --prepare to write only local config. Only --apply migrates and deploys.'
    ].join('\n'));
    process.exit(0);
  }
  const config = productionConfig(process.env);
  const folder = join(service, '.wrangler');
  mkdirSync(folder, { recursive: true });
  const target = join(folder, 'production.json');
  writeFileSync(target, JSON.stringify(config, null, 2) + '\n');
  if (option === '--prepare') {
    console.log('Prepared services/dispatcher/.wrangler/production.json locally. No remote changes.');
    process.exit(0);
  }
  const wrangler = join(workspace, 'node_modules/wrangler/bin/wrangler.js');
  const execute = args => execFileSync(process.execPath, [wrangler, ...args, '--config', target], { cwd: service, stdio: 'inherit' });
  execute(['d1', 'migrations', 'apply', 'DB', '--remote']);
  execute(['deploy']);
}
