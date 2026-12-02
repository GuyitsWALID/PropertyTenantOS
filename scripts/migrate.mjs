import { readFile, readdir } from 'node:fs/promises';
import { getMigrations } from 'better-auth/db/migration';
import { authOptions, database } from '../lib/auth.mjs';

const pool = database();
const directory = new URL('../db/', import.meta.url);
try {
  const connection = await pool.connect();
  try {
    await connection.query('begin');
    await connection.query("select pg_advisory_xact_lock(hashtext('propertyos:migrations'))");
    const { runMigrations } = await getMigrations(authOptions());
    await runMigrations();
    await connection.query('create table if not exists propertyos_migrations (name text primary key)');
    const applied = await connection.query('select name from propertyos_migrations');
    const appliedNames = new Set(applied.rows.map(row => row.name));
    for (const file of (await readdir(directory)).filter(name => name.endsWith('.sql')).sort()) {
      if (appliedNames.has(file)) continue;
      await connection.query(await readFile(new URL(file, directory), 'utf8'));
      await connection.query('insert into propertyos_migrations (name) values ($1)', [file]);
    }
    await connection.query('commit');
    console.log('Database migrations are up to date.');
  } catch (error) {
    await connection.query('rollback');
    throw error;
  } finally {
    connection.release();
  }
} finally {
  await pool.end();
}
