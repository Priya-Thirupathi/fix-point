// Prisma 7 reads its settings from here, not from schema.prisma.
// DATABASE_URL is built by docker-compose.yml from the values in .env; env() fails loudly if it is missing.
import { defineConfig, env } from 'prisma/config'

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
})
