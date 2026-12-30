import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import svgr from 'vite-plugin-svgr'
import { configDefaults } from 'vitest/config'

// Build-time provenance for the sider build footer (Shell.tsx). The app version comes from
// package.json (the single source the app already versions itself by), NOT a hardcoded literal;
// the build marker is the git short-SHA. Both resolve at build/serve start and are inlined as
// compile-time constants (`__APP_VERSION__` / `__APP_BUILD__`). Each degrades to a safe fallback
// (a container build with no `.git`, or a package.json without a real version, must not crash).
const appVersion = (() => {
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')) as { version?: string }
    return pkg.version || '0.0.0'
  } catch {
    return '0.0.0'
  }
})()

const appBuild = (() => {
  // CI image builds have no .git — the release workflow passes the commit as APP_BUILD instead
  if (process.env.APP_BUILD) {
    return process.env.APP_BUILD.slice(0, 7)
  }
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  } catch {
    return 'dev'
  }
})()

// Plugin to print current config name during development
const printConfigPlugin = () => ({
  configResolved(config: { command: string }) {
    if (config.command === 'serve') {
      const configName = process.env.VITE_CONFIG_NAME
      if (configName) {
        const configFile = `config.${configName}.json`
        // eslint-disable-next-line no-console
        console.log(`\n🔧 Using config: ${configFile}\n`)
      } else {
        // eslint-disable-next-line no-console
        console.log(`\n🔧 Using config: config.json\n`)
      }
    }
  },
  name: 'print-config',
})

/*
 * Where a built asset URL is written relative to the file that references it.
 *
 * `base` stays at its default `/`, so index.html keeps root-absolute tags (`/assets/index-*.js`).
 * That is what makes nginx deep links work: `/compositions/ns/name` falls back to index.html, and
 * a `./assets/...` tag would then resolve to `/compositions/ns/assets/...` and 404. `base: './'`
 * would do exactly that, which is why this is not a base change.
 *
 * Every URL that a JS chunk or a CSS file builds is written relative to that file instead:
 * imported images (`import logo from '.../logo.svg'`) become `new URL('logo-*.svg', import.meta.url)`,
 * and the preload helper resolves a lazy chunk's CSS and modulepreload deps the same way. Those
 * files all live in `assets/` next to the chunk, so the result is the same `/assets/...` under
 * nginx, and it stays correct when the bundle is served from a sub-path with no SPA fallback (a
 * static host, a CDN prefix). Root-absolute, they request `/assets/...` at the origin root: an
 * image breaks, and a chart's CSS preload is rejected, which makes the chart's lazy import throw.
 *
 * Exported so viteAssetUrls.test.ts can build with exactly this function.
 */
export const renderBuiltUrl = (_filename: string, { hostType }: { hostType: 'css' | 'html' | 'js' }) =>
  (hostType === 'html' ? undefined : { relative: true })

/*
 * THE STYLESHEETS DO NOT HOLD BACK THE FIRST TEXT. A stylesheet named in the head stops the browser from drawing anything until it is there,
 * the text index.html carries included: one that hangs left the previous page's colour on the screen, with nothing to read. So the built page
 * asks for each at once (`preload`, the priority it had) and names it for print only, which holds nothing back. The program
 * puts them in force and waits for them before it draws (src/startPages/startPage.ts), so the portal is never seen without its look; one that
 * cannot be had is let go, as a browser does. The program does it, and not a handler on the tag, because a gateway's `script-src` may forbid
 * those. The build only: the dev server puts the styles in through scripts. And only a page with the start page (`data-start`, index.html):
 * on any other one (visual/index.html) nothing would put the stylesheets in force.
 */
export const releaseStylesheets = (html: string): string => (!/<html\b[^>]*\sdata-start\b/.test(html) ? html : html.replace(
  /<link rel="stylesheet" crossorigin href="([^"]+)">/g,
  (_tag, href: string) => `<link rel="preload" as="style" crossorigin href="${href}">\n    <link rel="stylesheet" crossorigin href="${href}" media="print" data-start-style>`,
))

// Optional upstream base for the dev-only Autopilot same-origin proxy (see server.proxy below).
const autopilotProxyTarget = process.env.VITE_AUTOPILOT_PROXY_TARGET

// https://vitejs.dev/config/
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        // STABLE VENDOR FILES. Without this, every library that is used by the first page lands in the one entry file together with our
        // own code, so each release changes that file's name and a returning visitor downloads all of it again (7 MB, nothing of it
        // compressed on the wire before the nginx change). A library is only rebuilt into a vendor file's name when its own code
        // changed, so the files below keep their address from one release to the next and the browser keeps them.
        // A group is a `test` on the module's path; the first one that matches (highest `priority`) takes the module.
        // NO group for the icon packs (@fortawesome): the full set is a file of its own, fetched on demand (src/icons/allIcons.ts), and a group would
        // pull the whole pack's modules into the first page (measured: first load 7.7 -> 9.3 MB raw). Likewise no catch-all vendor group: it pulled
        // G2 and g6, which only lazy pages use, into the first page (+0.8 MB).
        codeSplitting: {
          groups: [
            { name: 'vendor-react', priority: 50, test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|@tanstack[\\/]query-core|@tanstack[\\/]react-query)[\\/]/ },
            { name: 'vendor-antd', priority: 40, test: /node_modules[\\/](antd|@ant-design[\\/](icons|icons-svg|cssinjs|cssinjs-utils|colors|fast-color|react-slick)|@rc-component|rc-[^\\/]+)[\\/]/ },
          ],
        },
      },
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        api: 'modern-compiler',
      },
    },
  },
  define: {
    __APP_BUILD__: JSON.stringify(appBuild),
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  experimental: {
    renderBuiltUrl,
  },
  plugins: [
    react(),
    svgr({
      svgrOptions: {
        icon: true,
      },
    }),
    printConfigPlugin(),
    { apply: 'build', name: 'release-stylesheets', transformIndexHtml: { handler: releaseStylesheets, order: 'post' } },
  ],
  server: {
    port: 4000,
    // Optional dev-only same-origin proxy for the Autopilot A2A endpoint, mirroring the
    // production nginx `location /agentiko/` and `location /autopilot/`. Opt in by pointing it at a
    // reachable kagent-ui, then set AGENTIKO_API_BASE_URL to "/agentiko" (Agent `agentiko`) or
    // "/autopilot" (Agent `autopilot`) in the active config. (In-cluster with
    // agentgateway on, the rail calls the gateway's URL directly and no proxy is involved.)
    // The rewrites below name `krateo-system`, the default namespace of the assistants (the chart's
    // `agentNamespace`, which nginx fills in at start); for another one, change them here.
    //   VITE_AUTOPILOT_PROXY_TARGET=http://<kagent-ui-or-gateway>:8080 npm run dev
    // Unset → no proxy is registered (no behavior change). Replaces the throwaway CORS proxy.
    ...(autopilotProxyTarget
      ? {
        proxy: {
          // ORDER IS SEMANTIC, not style: Vite matches proxy keys in declaration order, so the
          // specific sessions trace (the Evidence panel) has to be declared BEFORE the `/autopilot`
          // catch-all or it is rewritten to the A2A agent path and the panel reads an agent turn
          // instead of its trace. sort-keys would put the catch-all first, which is why it is off
          // for this object and only this object.
          // `/agentiko` and `/autopilot` mirror nginx's two agent locations, one per Agent.
          /* eslint-disable sort-keys/sort-keys-fix -- see above: declaration order routes requests */
          '/agentiko/sessions': {
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/agentiko\/sessions/, '/api/sessions'),
            target: autopilotProxyTarget,
          },
          '/agentiko': {
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/agentiko/, '/api/a2a/krateo-system/agentiko'),
            target: autopilotProxyTarget,
          },
          '/autopilot/sessions': {
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/autopilot\/sessions/, '/api/sessions'),
            target: autopilotProxyTarget,
          },
          '/autopilot': {
            changeOrigin: true,
            rewrite: (path: string) => path.replace(/^\/autopilot/, '/api/a2a/krateo-system/autopilot'),
            target: autopilotProxyTarget,
          },
          /* eslint-enable sort-keys/sort-keys-fix */
        },
      }
      : {}),
  },

  /*
   * Test timing. This block did not exist — the suite ran entirely on vitest defaults, which is
   * how two of its budgets ended up being values nobody chose.
   *
   * MEASURED, not guessed. A full run of all 1315 tests on an 8-core box: p50 0ms, p95 316ms — and
   * the slowest PASSING component test at 4850ms against the default 5000ms `testTimeout`. A 3%
   * margin is not a margin; it is a coin flip that happens to be landing heads. The three failures
   * in that run were 6301ms, 5259ms (both over the 5000ms test budget) and 1256ms (over Testing
   * Library's separate 1000ms `waitFor`, with the test budget barely touched).
   *
   * 30000ms gives ~6x headroom over the slowest passing test. That is deliberately generous: these
   * are jsdom + antd renders whose cost is dominated by style resolution, and the failure mode
   * being prevented is a test dying because a neighbouring fork got the CPU — not a test that
   * genuinely hangs, which still fails, just later.
   *
   * `setupFiles` carries the OTHER budget. Testing Library's async timeout is independent of
   * vitest's, so raising `testTimeout` alone leaves the 1256ms failure exactly as it was.
   *
   * Worker count is deliberately left at the default. Capping it would reduce contention, but it
   * treats the symptom and costs wall-clock on every run; timeouts sized from real measurements
   * are the fix. If flakiness survives this, capping is the next lever, not the first.
   */
  test: {
    // visual/ and e2e/ hold Playwright specs (`npm run visual`, `npm run e2e`), not vitest suites.
    exclude: [...configDefaults.exclude, 'visual/**', 'e2e/**'],
    hookTimeout: 30000,
    setupFiles: ['./src/test/setup.ts'],
    testTimeout: 30000,
  },
})
