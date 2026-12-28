import { defineConfig, loadEnv } from 'vite';

// Live end-to-end config: talks to the real Supabase project in .env.local.
export default defineConfig(({ mode }) => ({
  test: {
    include: ['e2e/**/*.live.ts'],
    environment: 'node',
    testTimeout: 120_000,
    hookTimeout: 120_000,
    fileParallelism: false,
    env: loadEnv(mode, process.cwd(), 'VITE_'),
  },
}));
