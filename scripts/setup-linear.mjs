const dryRun = process.argv.slice(2).every(argument => argument === '--dry-run');
if (!dryRun) throw new Error('Supported option: --dry-run');
const token = process.env.LINEAR_API_KEY;
if (!token) {
  console.log('BLOCKED_EXTERNAL: LINEAR_API_KEY unavailable. Discover IDs under Linear Settings → Teams → Workflow/Labels; open the project menu to copy its ID.');
} else {
  const response = await fetch('https://api.linear.app/graphql', {
    method: 'POST', headers: { authorization: token, 'content-type': 'application/json' },
    signal: AbortSignal.timeout(15_000), redirect: 'error',
    body: JSON.stringify({ query: `query AgentShipSetup {
      teams(first: 50) { nodes { id key name states(first: 50) { nodes { id name type } } } }
      projects(first: 100) { nodes { id name } }
      issueLabels(first: 100) { nodes { id name team { id } } }
    }` })
  });
  if (!response.ok) throw new Error(`Linear discovery returned HTTP ${response.status}`);
  const result = await response.json();
  if (!result.data || result.errors?.length) throw new Error('Linear discovery query failed');
  console.log(JSON.stringify({
    teams: result.data.teams.nodes,
    projects: result.data.projects.nodes.filter(item => /agentship|microlearn/i.test(item.name)),
    labels: result.data.issueLabels.nodes.filter(item => /^ai-(ready|simple|medium|complex)$/.test(item.name))
  }, null, 2));
}
