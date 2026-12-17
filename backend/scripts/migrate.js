import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { closePool, getPool } from '../src/config/db.js';
import { loadEnv } from '../src/config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATIONS_DIR = path.resolve(__dirname, '../database/migrations');
const MIGRATION_LOCK_ID = 7249103;

const EXPECTED_TABLES = {
  users: ['id', 'name', 'email', 'password_hash', 'created_at', 'updated_at'],
  glucose_readings: [
    'id',
    'user_id',
    'reading_date',
    'time_slot',
    'glucose_value',
    'created_at',
    'updated_at',
  ],
};

/**
 * Inspects existing public tables and columns before applying unrecorded migrations.
 * Avoids destructive changes if tables already exist without migration history.
 */
async function inspectExistingSchema(client) {
  const tableCheck = await client.query(
    `SELECT table_name
     FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN ('users', 'glucose_readings')
     ORDER BY table_name`
  );

  if (tableCheck.rows.length === 0) {
    return { existingTables: [], matchesExpected: false };
  }

  const existingTables = tableCheck.rows.map((r) => r.table_name);
  const colRes = await client.query(
    `SELECT table_name, column_name
     FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name IN ('users', 'glucose_readings')
     ORDER BY table_name, ordinal_position`
  );

  const actualColumns = {};
  for (const row of colRes.rows) {
    if (!actualColumns[row.table_name]) {
      actualColumns[row.table_name] = [];
    }
    actualColumns[row.table_name].push(row.column_name);
  }

  const matchesExpected = Object.entries(EXPECTED_TABLES).every(([table, expectedCols]) => {
    const actual = actualColumns[table] || [];
    return expectedCols.every((col) => actual.includes(col));
  });

  return { existingTables, matchesExpected, actualColumns };
}

/**
 * Strips standalone BEGIN; and COMMIT; statements so the runner can wrap
 * both the migration SQL and schema_migrations insert in one atomic transaction.
 */
function stripOuterTransaction(sql) {
  return sql
    .replace(/^\s*BEGIN\s*;\s*$/gim, '')
    .replace(/^\s*COMMIT\s*;\s*$/gim, '')
    .trim();
}

async function runMigrations() {
  loadEnv({ requireDatabaseUrl: true });
  const pool = getPool();
  if (!pool) {
    throw new Error('Database pool could not be initialized.');
  }

  const client = await pool.connect();

  try {
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_ID]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS public.schema_migrations (
        version VARCHAR(255) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE public.schema_migrations ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON TABLE public.schema_migrations FROM PUBLIC, anon, authenticated;
    `);

    const appliedRes = await client.query(
      'SELECT version FROM public.schema_migrations ORDER BY version ASC'
    );
    const appliedVersions = new Set(appliedRes.rows.map((r) => r.version));

    const entries = await fs.readdir(MIGRATIONS_DIR);
    const migrationFiles = entries.filter((name) => name.endsWith('.sql')).sort();

    if (migrationFiles.length === 0) {
      console.log('No migration files found.');
      return;
    }

    for (const file of migrationFiles) {
      if (appliedVersions.has(file)) {
        console.log(`Skipping already applied migration: ${file}`);
        continue;
      }

      if (file === '001_initial_schema.sql') {
        const inspection = await inspectExistingSchema(client);
        if (inspection.existingTables.length > 0) {
          if (!inspection.matchesExpected) {
            throw new Error(
              `Unrecorded existing tables (${inspection.existingTables.join(', ')}) differ from expected Phase 2 schema. Aborting without destructive changes.`
            );
          }
          console.warn(
            `Warning: Tables (${inspection.existingTables.join(', ')}) already exist without migration history; schema matches expected columns. Skipping destructive recreation.`
          );
          await client.query(
            'INSERT INTO public.schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING',
            [file]
          );
          continue;
        }
      }

      const rawSql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
      const migrationSql = stripOuterTransaction(rawSql);

      await client.query('BEGIN');
      try {
        await client.query(migrationSql);
        await client.query(
          'INSERT INTO public.schema_migrations (version) VALUES ($1)',
          [file]
        );
        await client.query('COMMIT');
        console.log(`Applied migration: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_ID]);
    } catch {
      // Ignore unlock error if connection already closed
    }
    client.release();
    await closePool();
  }
}

runMigrations().catch((error) => {
  console.error('Migration failed:', error.message);
  process.exit(1);
});
