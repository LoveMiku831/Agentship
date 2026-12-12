import { createServer, createConnection } from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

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
