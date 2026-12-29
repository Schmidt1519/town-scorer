// PostToolUse hook: lint each TypeScript file right after Claude edits it.
// Exit code 2 sends the lint errors back to Claude so it fixes them immediately.
import { execSync } from 'node:child_process';

// Swap to 'npx eslint' if you chose ESLint when creating the project.
const LINT_CMD = 'npx oxlint --deny-warnings';

let raw = '';
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  let filePath = '';
  try {
    filePath = JSON.parse(raw || '{}').tool_input?.file_path ?? '';
  } catch {
    process.exit(0); // unreadable input: don't block Claude
  }

  if (!/\.(ts|tsx)$/.test(filePath)) process.exit(0);

  try {
    execSync(`${LINT_CMD} "${filePath}"`, { stdio: 'pipe' });
    process.exit(0);
  } catch (err) {
    const output = `${err.stdout ?? ''}${err.stderr ?? ''}`.slice(-4000);
    process.stderr.write(`Lint errors in ${filePath}. Fix them before continuing:\n${output}`);
    process.exit(2);
  }
});
