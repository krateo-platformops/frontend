/**
 * The portal's three faces, served from the portal's own files.
 *
 * Inter (body), JetBrains Mono (code and identifiers) and Syne (the display role: page titles, the sign-in heading,
 * the agent's titles) come from the @fontsource packages and are bundled with the app. The browser fetches no font
 * from a third party: an installation without internet access, or one that must not call outside services, draws the
 * same faces as any other. Each weight file declares every script subset with a `unicode-range`, so a browser
 * downloads only the subsets the page's text uses.
 *
 * The weights are the ones the app has always loaded (Inter and Syne 400 to 800, JetBrains Mono 400 to 600). The
 * visual harness imports this same module, so screenshots and the app cannot draw different faces.
 */
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '@fontsource/inter/700.css'
import '@fontsource/inter/800.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/600.css'
import '@fontsource/syne/400.css'
import '@fontsource/syne/500.css'
import '@fontsource/syne/600.css'
import '@fontsource/syne/700.css'
import '@fontsource/syne/800.css'
