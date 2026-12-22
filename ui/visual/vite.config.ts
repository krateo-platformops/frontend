import { mergeConfig } from 'vite'

import base from '../vite.config'

/**
 * The visual-regression harness build: the app's own Vite config (same plugins, same defines),
 * pointed at visual/index.html instead of the app. The faces come from the app's own font module
 * (src/theme/fonts.ts, bundled), so the harness and the app draw the same fonts and no screenshot
 * depends on a third-party fetch.
 */
export default mergeConfig(base, {
  build: {
    outDir: 'dist-visual',
    rolldownOptions: { input: 'visual/index.html' },
  },
})
