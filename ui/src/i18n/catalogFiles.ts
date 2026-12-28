import type { NonDefaultLocale } from './locales'

/**
 * THE CATALOGS THAT ARE NOT IN THE PROGRAM, one file each (the default language's is in the program: i18n.ts). Here and not in i18n.ts
 * so that the first line of the program (startup.ts) can ask for one without importing the translation library. A supported language that is
 * not listed is a mistake the compiler reports (a Record over every Locale but the default).
 */
export const CATALOG_FILES: Record<NonDefaultLocale, () => Promise<{ default: Record<string, unknown> }>> = {
  it: () => import('./it.json'),
}
