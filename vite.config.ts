import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import pkg from './package.json' with { type: 'json' }

/** Nella versione pubblicata l'app non può contattare nessun altro sito. */
const contentSecurityPolicy = (): Plugin => ({
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: {
        'http-equiv': 'Content-Security-Policy',
        content:
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'",
      },
      injectTo: 'head-prepend',
    },
  ],
})

/** Finiscono nell'app senza passare dall'elenco dei moduli: service worker, stili, codice di Vite. */
const OUTSIDE_MODULES = [
  'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies', 'tailwindcss',
  'vite', 'vite-plugin-pwa',
]

function licenseOf(folder: string): string {
  const { name, version, license } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
  const files = readdirSync(folder).filter((file) => /^(licen[cs]e|notice)/i.test(file)).sort()
  const text = files
    .map((file) => readFileSync(join(folder, file), 'utf8'))
    // Vite elenca anche le librerie che usa per compilare: nell'app non ci sono.
    .map((content) => content.split('# Licenses of bundled dependencies')[0]!.trim())
    .join('\n\n')
  return `${name} ${version} (${license})\n\n${text || 'The package does not include a licence text.'}`
}

/** Riporta gli avvisi di licenza delle librerie che finiscono davvero nell'app pubblicata. */
const thirdPartyLicenses = (): Plugin => ({
  name: 'third-party-licenses',
  apply: 'build',
  generateBundle(_options, bundle) {
    const folders = new Set(OUTSIDE_MODULES.map((name) => join('node_modules', name)))
    for (const output of Object.values(bundle)) {
      if (output.type !== 'chunk') continue
      for (const id of Object.keys(output.modules)) {
        const folder = /^.*node_modules\/(?:@[^/]+\/)?[^/]+/.exec(id)?.[0]
        if (folder && existsSync(join(folder, 'package.json'))) folders.add(folder)
      }
    }
    const texts = new Set([...folders].map(licenseOf))
    texts.add(`Fonts: Schibsted Grotesk, DM Mono (OFL-1.1)\n\n${readFileSync('src/fonts/OFL.txt', 'utf8').trim()}`)
    this.emitFile({
      type: 'asset',
      fileName: 'third-party-licenses.txt',
      source: [
        'ClockBank includes the following third-party software.',
        ...[...texts].sort((a, b) => a.localeCompare(b, 'en')),
      ].join(`\n\n${'-'.repeat(80)}\n\n`) + '\n',
    })
  },
})

export default defineConfig({
  // Percorsi relativi: l'app funziona qualunque sia il nome del repository su GitHub Pages.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [
    react(),
    tailwindcss(),
    contentSecurityPolicy(),
    thirdPartyLicenses(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        name: 'ClockBank',
        short_name: 'ClockBank',
        description: 'Timbrature di lavoro e banca ore',
        lang: 'it',
        id: './',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#f7f4eb',
        theme_color: '#f7f4eb',
        categories: ['productivity'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,webmanifest}'],
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [/\.txt$/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
})
