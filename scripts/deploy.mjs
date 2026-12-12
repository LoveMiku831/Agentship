import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { identity, outputs, workerCall } from './control-plane.mjs';
import { validSha } from './ticket.mjs';

export function deploymentOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('PAGES_ORIGIN');
  }
  return url.origin;
}

export function canDeploy(ref, local, remote) {
  return ref === 'refs/heads/main' && validSha(local) && local === remote;
}

export async function checkPages(value, sha, options = {}) {
  const origin = deploymentOrigin(value);
  if (!validSha(sha)) throw new Error('DEPLOYMENT_SHA');
  const transport = options.transport ?? fetch;
  const delay = options.delay ?? sleep;
  const attempts = options.attempts ?? 8;
  let lastCode = 'HEALTH_UNAVAILABLE';
  for (let index = 0; index < attempts; index++) {
    try {
      const version = new URL('/version.json', origin);
      version.searchParams.set('check', `${sha}-${index}`);
      const init = { signal: AbortSignal.timeout(9_000), redirect: 'error', cache: 'no-store' };
      const res = await transport(version, init);
      if (!res.ok) throw new Error('VERSION_HTTP');
      if ((await res.json()).sha !== sha) throw new Error('VERSION_MISMATCH');
      const page = await transport(origin, init);
      if (!page.ok) throw new Error('PAGE_HTTP');
      return { status: 'DEPLOYED', url: origin, sha };
    } catch (error) {
      lastCode = ['VERSION_HTTP', 'VERSION_MISMATCH', 'PAGE_HTTP'].includes(error.message) ? error.message : 'HEALTH_UNAVAILABLE';
      if (index + 1 < attempts) await delay(6500);
    }
  }
  throw new Error(lastCode);
}

export async function sendDeployment(env, payload, options = {}) {
  const call = options.call ?? workerCall;
  const delay = options.delay ?? sleep;
  for (let attempt = 1; ; attempt++) {
    try {
      return await call(env, '/internal/deployments', { ...identity(env), ...payload });
    } catch (error) {
      if (attempt === 4 || (error.status && error.status !== 429 && error.status < 500)) throw error;
      await delay(1500 * attempt);
    }
  }
}

async function main() {
  const [, , command, arg] = process.argv;
  const env = process.env;
  const sha = env.GITHUB_SHA;
  if (!validSha(sha)) throw new Error('DEPLOYMENT_SHA');
  if (command === 'version') {
    writeFileSync(join(arg, 'version.json'), JSON.stringify({ sha }) + '\n');
  } else if (command === 'fresh') {
    const remote = execFileSync('git', ['ls-remote', 'origin', 'refs/heads/main'], { encoding: 'utf8' }).split(/\s/)[0];
    outputs({ current: canDeploy(env.GITHUB_REF, sha, remote) });
  } else if (command === 'health') {
    const result = await checkPages(env.AGENTSHIP_PAGES_URL, sha);
    console.log(JSON.stringify(result));
  } else if (command === 'report') {
    await sendDeployment(env, { sha, status: env.DEPLOY_RESULT, url: deploymentOrigin(env.AGENTSHIP_PAGES_URL) });
  } else {
    throw new Error('Unsupported deployment command');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
