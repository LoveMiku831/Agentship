import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  testDir: 'apps/microlearn/e2e',
  use: { baseURL: 'http://127.0.0.1:4173', trace: 'retain-on-failure' },
  webServer: {
    command: 'node ../../node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4173 --strictPort',
    cwd: fileURLToPath(new URL('apps/microlearn/', import.meta.url)),
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false
  }
});
