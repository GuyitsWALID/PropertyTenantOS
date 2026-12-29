import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const localDataDir = path.join(rootDir, '.local-postgres', 'data');
const localLogFile = path.join(rootDir, '.local-postgres', 'postgres.log');

function canConnect(host, port, timeoutMs = 800) {
  return new Promise(resolve => {
    const socket = net.createConnection({ host, port });
    const done = ok => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

function findPgCtl() {
  const bin = process.platform === 'win32' ? 'pg_ctl.exe' : 'pg_ctl';
  const probe = spawnSync(bin, ['--version'], { stdio: 'ignore' });
  if (probe.status === 0) return bin;
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\PostgreSQL';
    if (fs.existsSync(base)) {
      const versions = fs.readdirSync(base).sort((a, b) => Number(b) - Number(a));
      for (const ver of versions) {
        const candidate = path.join(base, ver, 'bin', 'pg_ctl.exe');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

export async function ensureLocalDb() {
  const urlString = process.env.DATABASE_URL;
  if (!urlString || !fs.existsSync(localDataDir)) return false;

  let parsed;
  try {
    parsed = new URL(urlString);
  } catch {
    return false;
  }

  const host = parsed.hostname;
  const port = Number(parsed.port) || 5432;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) return false;

  const alreadyRunning = await canConnect(host === 'localhost' ? '127.0.0.1' : host, port);
  if (!alreadyRunning) {
    const pgCtl = findPgCtl();
    if (!pgCtl) {
      console.warn(`Local PostgreSQL at ${host}:${port} is not running and pg_ctl was not found in PATH.`);
      return false;
    }
    console.log(`Starting local PostgreSQL cluster (${localDataDir}) on ${host}:${port}...`);
    const start = spawnSync(
      pgCtl,
      ['-D', localDataDir, '-l', localLogFile, '-o', `-p ${port} -h 127.0.0.1`, '-w', 'start'],
      { stdio: 'ignore' },
    );
    if (start.status !== 0) {
      console.warn(`Could not start local PostgreSQL cluster (exit ${start.status}). See ${localLogFile}.`);
      return false;
    }
  }

  const migrate = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('./migrate.mjs', import.meta.url))],
    { stdio: 'inherit', env: process.env },
  );
  if (migrate.status !== 0) {
    throw new Error('Local database migration failed.');
  }
  return true;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  await ensureLocalDb();
}
