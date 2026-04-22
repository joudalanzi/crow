import { defineConfig } from '@playwright/test';
import fs from 'node:fs';

const storageStatePath = './.auth/admin.json';

export default defineConfig({
  testDir: './tests',
  reporter: [['list'], ['html', { open: 'never' }]],
  timeout: 180000,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'setup',
      testMatch: /auth\.setup\.spec\.js/,
      use: { headless: false },
    },
    {
      name: 'e2e',
      dependencies: ['setup'],
      testIgnore: /auth\.setup\.spec\.js/,
      use: { storageState: fs.existsSync(storageStatePath) ? storageStatePath : undefined },
    },
  ],
  // If a test fails once, retry to capture trace.
  retries: 1,
});

