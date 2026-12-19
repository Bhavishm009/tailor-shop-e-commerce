import { config } from 'dotenv'
import { defineConfig } from 'prisma/config'

config({ path: '.env.local' })
config()

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Allow `prisma generate` during CI `postinstall` even before `DATABASE_URL` is injected.
    url:
      process.env.DATABASE_URL ||
      'postgresql://postgres:postgres@localhost:5432/tailorhub',
  },
})
