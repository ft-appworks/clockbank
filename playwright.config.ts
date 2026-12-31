import { defineConfig, devices } from '@playwright/test'

// I selettori di data e ora seguono la lingua del sistema, come sul telefono.
const chromiumInItalian = { launchOptions: { args: ['--lang=it-IT'], env: { ...process.env, LANG: 'it_IT.UTF-8', LANGUAGE: 'it' } } }

const common = { locale: 'it-IT', timezoneId: 'Europe/Rome', serviceWorkers: 'block' } as const

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  timeout: 15_000,
  expect: { timeout: 4_000 },
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure' },
  webServer: {
    command: 'npx vite build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], ...common, ...chromiumInItalian } },
    {
      // Schermo più piccolo supportato. WebKit gira nella CI, dove il motore è installabile.
      name: 'iphone',
      use: {
        ...devices['iPhone SE'],
        ...common,
        viewport: { width: 375, height: 667 },
        ...(process.env.E2E_WEBKIT ? {} : { defaultBrowserType: 'chromium', browserName: 'chromium', ...chromiumInItalian }),
      },
    },
  ],
})
