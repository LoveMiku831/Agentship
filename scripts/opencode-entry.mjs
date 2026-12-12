import { createServer, createConnection } from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { accessSync, constants, readFileSync } from 'node:fs';

// Check the enforced mounts and credential boundary before invoking the CLI.
function writable(path) {
  try {
    accessSync(path, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}
const protectedPaths = ['/workspace/package.json', '/workspace/.git/HEAD', '/input/opencode.json'];
const protectedEnv = ['MODEL_API_KEY', 'OPENAI_API_KEY', 'AGENTSHIP_INTERNAL_TOKEN', 'GH_TOKEN', 'GITHUB_TOKEN', 'CLOUDFLARE_API_TOKEN'];
if (protectedPaths.some(writable) || protectedEnv.some(name => Object.hasOwn(process.env, name)) ||
    !writable('/workspace/apps/microlearn/src')) process.exit(1);

const tool = spawnSync('/tool/opencode', ['--version'], { encoding: 'utf8', timeout: 15_000 });
if (tool.status !== 0 || tool.stdout.trim() !== '1.19.6') process.exit(1);

const bridge = createServer(client => {
  const relay = createConnection('/input/relay.sock');
  client.on('error', () => relay.destroy());
  relay.on('error', () => client.destroy());
  client.pipe(relay).pipe(client);
});
bridge.listen(17331, '127.0.0.1', () => {
  const prompt = readFileSync('/input/prompt.md', 'utf8');
  const child = spawn('/tool/opencode', ['run', '--format', 'json', '--model', process.env.AGENTSHIP_MODEL, '--', prompt],
    { cwd: '/workspace', stdio: ['ignore', 'inherit', 'inherit'] });
  child.once('error', () => process.exit(1));
  child.once('close', code => process.exit(code ?? 1));
});
