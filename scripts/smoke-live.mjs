import { spawnSync } from 'node:child_process';
import { workerCall } from './control-plane.mjs';
import { policy } from './ticket.mjs';
import { activePolicyFingerprint } from './model-policy.mjs';

const repo = 'LoveMiku831/Agentship';
const cases = {
  'manual-title': {
    title: 'Rename the first MicroLearn unit',
    description: 'Show “Foundations of AI” as the title of the first unit on the course overview.',
    acceptance: 'The overview shows the new unit title, and all four original lessons remain in that unit.',
    complexity: 'simple'
  },
  'manual-plan': {
    title: 'Add a progress note to the course and lesson views',
    description: 'Represent the display text in the progress module and use it in both views.',
    acceptance: 'The overview and lesson show the same completed lesson count; refreshing retains it.',
    complexity: 'medium'
  }
};
const args = process.argv.slice(2);
async function ledgerCheck() {
  const ledger = await workerCall(process.env, '/internal/summary');
  if (ledger.budget?.policyHash !== activePolicyFingerprint) {
    throw new Error('POLICY_MISMATCH: deploy the same reviewed model policy to Worker and main');
  }
  if (!Number.isSafeInteger(ledger.budget.remainingMicrousd) || ledger.budget.remainingMicrousd < 0) {
    throw new Error('Invalid Worker budget');
  }
  return ledger.budget;
}

if (args.length === 1 && args[0] === '--check') {
  await ledgerCheck();
  console.log('Authenticated Worker ledger and model policy verified. No inference or dispatch.');
  process.exit(0);
}
const execute = args.includes('--execute');
const parsed = args.filter(item => item !== '--execute');
if (parsed.length && (parsed.length !== 2 || parsed[0] !== '--case')) {
  throw new Error('Use --case manual-title|manual-plan|linear-progress, optionally --execute for manual cases');
}
const name = parsed[1] ?? 'manual-title';
if (name === 'linear-progress') {
  if (execute) throw new Error('The configured Linear Ready state and ai-ready label start this ticket');
  console.log(`Title: Show completion when revisiting a lesson
## Goal
Show whether the current lesson has already been completed.
## Scope
apps/microlearn/src/
## Acceptance
- Completing the lesson shows its completed state when revisited.
- Refreshing preserves the completed state.
## Constraints
Keep existing storage keys and dependencies.
`);
} else {
  const task = cases[name];
  if (!task) throw new Error('Unknown acceptance case');
  const dispatch = [
    'workflow', 'run', 'agentship.yml', '--repo', repo, '--ref', 'main', '-f', 'mode=live',
    '-f', `task=${task.title}`, '-f', `description=${task.description}`, '-f', `acceptance=${task.acceptance}`,
    '-f', `complexity=${task.complexity}`
  ];
  if (execute) {
    const budget = await ledgerCheck();
    const route = policy.budget.routes[task.complexity];
    if (budget.remainingMicrousd < (route.plan ?? route.code).reserve) {
      throw new Error('Ledger unavailable or insufficient budget for the first paid stage');
    }
    const result = spawnSync('gh', dispatch, { stdio: 'inherit', shell: false, windowsHide: true });
    if (result.error || result.status !== 0) throw new Error('GitHub CLI dispatch failed');
  } else {
    console.log(`Case: ${name}\nExpected mode: live with Worker ledger\nDry run. No work was dispatched.\n${JSON.stringify(['gh', ...dispatch])}`);
  }
}
