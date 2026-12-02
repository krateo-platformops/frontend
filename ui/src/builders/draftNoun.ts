import { t } from '../i18n'

import type { DraftKindPlugin, DraftNounForm } from './draftKinds'

/**
 * A draft kind's noun, in the language in force, in the form a sentence needs (`a`, `artifact`,
 * `builder`, `short`, `the`, `this`: draftKinds.ts). The article or demonstrative is part of the
 * catalog message, so a language whose articles agree in gender with the noun writes its own; text
 * that took a bare English noun from code could not.
 */
export const draftNoun = (plugin: Pick<DraftKindPlugin, 'nounKeys'>, form: DraftNounForm): string => t(plugin.nounKeys[form])

/** For a sentence that opens with the noun: "the page" is "The page". The first letter only. */
export const sentenceCase = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1)
