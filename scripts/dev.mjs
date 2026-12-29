import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureLocalDb } from './ensure-local-db.mjs';

await ensureLocalDb();

const nextBin = fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url));
const result = spawnSync(process.execPath, [nextBin, 'dev', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});
if (result.error) throw result.error;
process.exit(result.status ?? 0);
