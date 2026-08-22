// Runs before any test module loads (jest setupFiles).
// Points the application under test to the dedicated e2e database.
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://postgres:postgres@localhost:5434/transport_test?schema=public';
