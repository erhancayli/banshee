import { execSync } from 'child_process';

const changed = execSync('git diff --name-only -- tests/golden', { encoding: 'utf8' }).trim();
if (changed) {
  console.error(
    'Golden properties are protected: revert tests/golden ' +
    '(git restore tests/golden) and fix the code instead'
  );
  process.exit(1);
}
