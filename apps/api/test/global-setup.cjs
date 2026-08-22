/**
 * Jest global setup for the e2e suite.
 *
 * 1. Ensures the test database exists (best-effort; the docker compose init
 *    script normally creates `transport_test` on first boot).
 * 2. Applies migrations with `prisma migrate deploy` so the suite always runs
 *    against the real schema — including the no_unit_overlap exclusion
 *    constraint, which is exactly what the concurrency test exercises.
 */
const { execSync } = require('node:child_process');
const path = require('node:path');

const DEFAULT_TEST_URL =
  'postgresql://postgres:postgres@localhost:5434/transport_test?schema=public';
const TEST_URL = process.env.TEST_DATABASE_URL || DEFAULT_TEST_URL;

async function ensureDatabase() {
  // Swap the database name for the maintenance database.
  const adminUrl = TEST_URL.replace(/\/[^/?]+(\?|$)/, '/postgres$1');
  const { PrismaClient } = require('@prisma/client');
  const client = new PrismaClient({ datasources: { db: { url: adminUrl } } });
  try {
    await client.$executeRawUnsafe('CREATE DATABASE "transport_test"');
    console.log('[e2e-setup] created database transport_test');
  } catch (err) {
    const message = String(err?.message ? err.message : err);
    if (!/already exists|42P04/i.test(message)) {
      console.warn(
        `[e2e-setup] could not create transport_test (${message.trim()}); assuming it exists.`,
      );
    }
  } finally {
    await client.$disconnect();
  }
}

module.exports = async function globalSetup() {
  await ensureDatabase();
  execSync('npx prisma migrate deploy', {
    cwd: path.join(__dirname, '..'),
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: TEST_URL },
  });
};
