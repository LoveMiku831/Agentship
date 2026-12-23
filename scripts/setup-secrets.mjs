import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = 'LoveMiku831/Agentship';
const config = 'services/dispatcher/.wrangler/production.json';
const wrangler = ['node_modules/wrangler/bin/wrangler.js'];
const gh = (...args) => command('gh', args);
const cf = (...args) => command(process.execPath, [...wrangler, ...args]);

// Never put secret values in argv, a file, or the error object shown to the operator.
function command(bin, args, input) {
  const result = spawnSync(bin, args, {
    input, encoding: 'utf8', timeout: 60_000, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']
  });
  if (result.status !== 0) throw new Error('CLI request failed');
  return result.stdout.trim();
}

async function hiddenInput(name, hint) {
  console.log(`\n${name}\n${hint}\n请粘贴到本窗口，输入隐藏，按回车提交，留空跳过。`);
  const sink = new Writable({ write(_data, _encoding, done) { done(); } });
  const prompt = createInterface({ input: process.stdin, output: sink, terminal: true, historySize: 0 });
  try {
    return (await prompt.question('')).trim();
  } finally {
    prompt.close();
    sink.end();
  }
}

export async function validateSecret(name, value, target, transport = fetch) {
  if (!/^[\x21-\x7e]{16,4096}$/.test(value)) throw new Error('Invalid input');
  const request = async (url, options) => {
    const response = await transport(url, { ...options, signal: AbortSignal.timeout(15000), redirect: 'error' });
    if (!response.ok) throw new Error('Access denied');
    return response.json();
  };
  if (name === 'GITHUB_DISPATCH_TOKEN' && value.startsWith('github_pat_')) {
    const auth = { headers: { authorization: `Bearer ${value}` } };
    const base = `https://api.github.com/repos/${repo}`;
    const workflow = await request(`${base}/actions/workflows/agentship.yml`, auth);
    if (workflow.path !== '.github/workflows/agentship.yml' || workflow.state !== 'active') throw new Error('Wrong workflow');
    await request(`${base}/pulls?per_page=1`, auth);
    await request(`${base}/git/ref/heads/main`, auth);
  } else if (name === 'LINEAR_API_KEY' && value.startsWith('lin_api_')) {
    const result = await request('https://api.linear.app/graphql', {
      method: 'POST', headers: { authorization: value, 'content-type': 'application/json' },
      body: JSON.stringify({ query: 'query($id: String!) { project(id: $id) { id teams { nodes { id } } } }',
        variables: { id: target.vars.LINEAR_PROJECT_ID } })
    });
    const project = result.data?.project;
    if (result.errors?.length || project?.id !== target.vars.LINEAR_PROJECT_ID ||
        !project.teams.nodes.some(team => team.id === target.vars.LINEAR_TEAM_ID)) throw new Error('Wrong project');
  } else if (name === 'CLOUDFLARE_API_TOKEN' && !/^(github_|gh[pousr]_|lin_|sk-)/.test(value)) {
    const account = target.account_id;
    if (!/^[a-f0-9]{32}$/.test(account)) throw new Error('Wrong account');
    const pages = await request(`https://api.cloudflare.com/client/v4/accounts/${account}/pages/projects/${target.page}`,
      { headers: { authorization: `Bearer ${value}` } });
    if (!pages.success || pages.result.source || pages.result.production_branch !== 'main' ||
        `https://${pages.result.subdomain}` !== target.vars.AGENTSHIP_PAGES_URL) throw new Error('Wrong Pages project');
  } else if (name !== 'LINEAR_WEBHOOK_SECRET' || /^(github_|gh[pousr]_|lin_api_|sk-)/.test(value)) {
    throw new Error('Wrong credential type');
  }
}

async function main(args) {
  if (!args.length || (args.length === 1 && args[0] === '--dry-run')) {
    console.log('Preview only. Use --apply in a private interactive terminal to fill missing Worker and Pages secrets.');
    return;
  }
  if (args.length !== 1 || args[0] !== '--apply' || !process.stdin.isTTY || !process.stdout.isTTY) throw new Error();
  const target = JSON.parse(readFileSync(config, 'utf8'));
  const vars = JSON.parse(gh('variable', 'list', '-R', repo, '--json', 'name,value'));
  const variable = name => vars.find(item => item.name === name)?.value;
  const origin = variable('AGENTSHIP_WORKER_URL');
  const page = variable('AGENTSHIP_PAGES_PROJECT') || 'agentship-microlearn';
  if (target.vars.GITHUB_REPOSITORY !== repo || target.name !== 'agentship-dispatcher' ||
      variable('CLOUDFLARE_ACCOUNT_ID') !== target.account_id || !/^[a-z0-9-]+$/.test(page) ||
      variable('AGENTSHIP_PAGES_URL') !== target.vars.AGENTSHIP_PAGES_URL ||
      !/^https:\/\/agentship-dispatcher\.[a-z0-9-]+\.workers\.dev$/.test(origin)) throw new Error();
  const present = JSON.parse(cf('secret', 'list', '--config', config, '--format', 'json')).map(item => item.name);
  if (!present.includes('AGENTSHIP_INTERNAL_TOKEN')) throw new Error();
  const pages = ['-R', repo, '--env', 'pages-production'];
  const branches = JSON.parse(gh('api', `repos/${repo}/environments/pages-production/deployment-branch-policies`)).branch_policies;
  if (branches.length !== 1 || branches[0].name !== 'main' || branches[0].type !== 'branch') throw new Error();
  const deployed = JSON.parse(gh('secret', 'list', ...pages, '--json', 'name'));
  if (deployed.some(item => item.name === 'CLOUDFLARE_API_TOKEN')) present.push('CLOUDFLARE_API_TOKEN');
  for (const [name, hint] of [
    ['GITHUB_DISPATCH_TOKEN', '仅选 LoveMiku831/Agentship。Actions 读写，Contents 和 Pull requests 只读。'],
    ['LINEAR_API_KEY', 'Linear 仅限 LM，读取、创建评论、创建和更新工单。无需 Admin。'],
    ['CLOUDFLARE_API_TOKEN', '仅选目标账号，Cloudflare Pages Edit。不要使用 Global API Key。'],
    ['LINEAR_WEBHOOK_SECRET', `Linear 的 LM 团队 Issue Webhook 签名密钥。目标 ${origin}/webhooks/linear`]
  ]) {
    if (present.includes(name) || (name === 'LINEAR_WEBHOOK_SECRET' && !present.includes('LINEAR_API_KEY'))) continue;
    const value = await hiddenInput(name, hint);
    if (!value) continue;
    try {
      await validateSecret(name, value, { ...target, page });
      if (name === 'CLOUDFLARE_API_TOKEN') {
        command('gh', ['secret', 'set', name, ...pages], value);
      } else {
        command(process.execPath, [...wrangler, 'secret', 'put', name, '--config', config], value);
      }
      present.push(name);
      console.log(`${name} 已保存。写权限及签名须通过实际工作流验证。`);
    } catch {
      console.error(`${name} 验证或写入失败。可重跑以补齐缺项。`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch(() => {
    console.error('请在仓库根目录使用交互终端，确认 gh、Wrangler 登录及生产配置后重试。');
    process.exitCode = 1;
  });
}
