import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

// The integration tests truncate tables, so refuse to run against anything but a *_test database.
const testDatabaseUrl = process.env.DATABASE_URL_TEST
const testDatabaseName = testDatabaseUrl ? new URL(testDatabaseUrl).pathname.slice(1) : ''
if (!testDatabaseName.endsWith('_test')) {
  throw new Error(
    `DATABASE_URL_TEST must point at a database whose name ends in "_test" (got "${testDatabaseName || 'nothing'}"). ` +
      'Run the tests with: docker compose exec app npm test',
  )
}

export default defineConfig({
  resolve: {
    alias: [
      { find: /^@\//, replacement: root },
      // Next implements `import 'server-only'` in its compiler; outside Next it is an empty marker.
      { find: /^server-only$/, replacement: `${root}tests/setup/server-only-stub.ts` },
    ],
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    env: {
      DATABASE_URL: testDatabaseUrl!,
      // A new random secret each run: tests never use the real TOKEN_SECRET, and none is kept in the repo.
      // Every test file in a run gets the same value (this config is evaluated once), so tokens stay consistent.
      TOKEN_SECRET: randomBytes(32).toString('base64'),
    },
    globalSetup: ['tests/setup/global-setup.ts'],
    setupFiles: ['tests/setup/disconnect.ts'],
    // Test files share one database, so run them one after another.
    fileParallelism: false,
    testTimeout: 30_000,
  },
})
