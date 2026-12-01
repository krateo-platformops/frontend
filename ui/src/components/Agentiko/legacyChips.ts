/**
 * The ONE place that reads a refusal chip's English label.
 *
 * Every chip the portal builds now says it was refused in a field (`refused`, with its `reason`), set
 * where the chip is made (actionBridge `refused`, controllerVerbs `refuse`, chartVerbs `refusal`). A chip
 * saved in a conversation before those fields existed carries only the sentence
 * "<verb> — this portal did not run it (<reason>)". When such a conversation is read back
 * (conversationStore.settleRestoredMessages) the sentence is turned into the fields here, once, so no
 * other code reads that prose — and this can be deleted when the old conversations have aged out.
 *
 * The match is on English because the saved text is English; a chip saved in another language would
 * simply not be recognised, and read as an applied chip, which is what it was before the fields.
 */
import type { AgentikoActionChip } from './types'

/** A reason as the chip carries it: the parenthesis, trimmed, with the closing full stop dropped. */
export const chipReason = (reason: string | undefined): string | undefined => {
  const cleaned = reason?.trim().replace(/[.\s]+$/, '')
  return cleaned || undefined
}

const REFUSED_SENTENCE = / — this portal did not run it(?: \(([\s\S]+)\))?$/

/**
 * A chip restored from before the fields: the fields its sentence implies. A chip saved after `refused`
 * existed but before `reason` does (it says refused, with no reason) is given the reason. Any other chip
 * is returned as it is.
 */
export const restoreChip = (chip: AgentikoActionChip): AgentikoActionChip => {
  if (chip.label.slice(0, chip.verb.length) !== chip.verb) { return chip }
  const match = REFUSED_SENTENCE.exec(chip.label)
  if (!match || match.index !== chip.verb.length) { return chip }
  const reason = chipReason(match[1])
  if (chip.refused === true && (chip.reason !== undefined || !reason)) { return chip }
  return { ...chip, refused: true, ...(reason && chip.reason === undefined ? { reason } : {}) }
}

export const restoreChips = (chips: AgentikoActionChip[] | undefined): AgentikoActionChip[] | undefined => {
  if (!chips) { return chips }
  const restored = chips.map(restoreChip)
  return restored.some((chip, index) => chip !== chips[index]) ? restored : chips
}
