import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

function run(args) {
  const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const vercelEnv = process.env.VERCEL_ENV;
if (vercelEnv === 'production') {
  console.log('Running database migrations for production deployment...');
  run([
    '--env-file-if-exists=.env',
    '--env-file-if-exists=.env.local',
    fileURLToPath(new URL('./migrate.mjs', import.meta.url)),
  ]);
} else {
  console.log(`Skipping database migrations (VERCEL_ENV=${vercelEnv || 'unset'}).`);
}

run([
  fileURLToPath(new URL('../node_modules/next/dist/bin/next', import.meta.url)),
  'build',
]);
