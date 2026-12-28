/**
 * EVERY icon of the three free Font Awesome packs, in one file that is loaded ON DEMAND (registry.ts), the first time a page asks for a
 * name the program does not carry (staticIcons.generated.ts). Nothing else may import the packs: `FontAwesomeIcon.test.tsx` fails if it does.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fab } from '@fortawesome/free-brands-svg-icons'
import { far } from '@fortawesome/free-regular-svg-icons'
import { fas } from '@fortawesome/free-solid-svg-icons'

export const addEveryIcon = (): void => { library.add(fab, fas, far) }
