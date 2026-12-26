import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4178';
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  workers: 1,
  reporter: 'list',
  use: { baseURL, serviceWorkers: 'block', trace: 'retain-on-failure' },
  webServer: {
    command: 'vite preview --outDir ../build/pages --host 127.0.0.1 --port 4178 --strictPort',
    url: baseURL,
  },
  projects: [
    {
      name: 'desktop',
      use: {
        browserName: 'chromium',
        launchOptions: { args: ['--enable-unsafe-swiftshader'] },
        viewport: { width: 1366, height: 768 },
      },
    },
    {
      name: 'mobile',
      use: { browserName: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
});
