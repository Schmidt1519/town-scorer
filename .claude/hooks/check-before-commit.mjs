// PreToolUse hook (Bash): block `git commit` unless lint, type check and tests all pass.
// Exit code 2 cancels the commit and sends the failure output back to Claude.
import { execSync } from 'node:child_process';

const CHECKS = 'npm run lint && npx tsc -b && npm test';

let raw = '';
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  let command = '';
  try {
    command = JSON.parse(raw || '{}').tool_input?.command ?? '';
  } catch {
    process.exit(0);
  }

  if (!/\bgit\s+commit\b/.test(command)) process.exit(0);

  try {
    execSync(CHECKS, { stdio: 'pipe', timeout: 170_000 });
    process.exit(0);
  } catch (err) {
    const output = `${err.stdout ?? ''}${err.stderr ?? ''}`.slice(-4000);
    process.stderr.write(
      `Commit blocked: lint, type check or tests failed. Fix the cause, then commit again.\n${output}`,
    );
    process.exit(2);
  }
});
