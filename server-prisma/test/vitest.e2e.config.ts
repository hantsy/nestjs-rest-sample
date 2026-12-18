import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    root: '.',
    include: ['test/**/*.e2e-spec.ts'],
    // E2E specs share one PostgreSQL instance and the seeders wipe and reseed
    // tables, so files must not run concurrently. Replaces Jest's `--runInBand`.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      SEED_DATABASE: 'true',
      DATABASE_URL:
        process.env.DATABASE_URL ??
        'postgresql://postgres:password@localhost:5433/nestjs_prisma_sample?schema=public',
      JWT_SECRET_KEY: 'test-jwt-secret-key-for-e2e-tests',
      JWT_REFRESH_SECRET_KEY: 'test-jwt-refresh-secret-key-for-e2e',
      SENDGRID_API_KEY: 'SG.test-key-for-e2e-tests',
    },
  },
});
