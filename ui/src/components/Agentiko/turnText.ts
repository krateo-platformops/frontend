import type { AgentikoFrame } from './types'

/**
 * The text of one turn. A turn is text pieces separated by tool calls: the model says something, calls a tool, says more. A text frame
 * that REPLACES (a message the model has finished, or the turn's artifact) replaces only the piece being written, the one since the last
 * tool call; the pieces before it stay, one paragraph apart. Replacing everything collected in the turn dropped the answer whenever a
 * closing line came after a tool call (suggestFollowups, navigate).
 *
 * The artifact is the turn's definitive output, so one that already holds the pieces before the current one (it is the whole turn)
 * replaces the whole turn instead, and nothing is said twice; one that is only the current piece replaces just that; with nothing
 * collected before it, it is the answer.
 */
export interface TurnText {
  /** The pieces a tool call has ended. */
  ended: string[]
  /** The piece being written. */
  piece: string
}

export const emptyTurnText = (): TurnText => ({ ended: [], piece: '' })

/** What the turn has said so far, the pieces one paragraph apart. */
export const turnTextOf = (turn: TurnText): string => [...turn.ended, turn.piece].filter((piece) => piece.trim() !== '').join('\n\n')

/** A text frame: appended to the piece being written, or replacing it (or, for a text that holds the earlier pieces, the whole turn). */
export const withText = (turn: TurnText, delta: string, replace: boolean): TurnText => {
  if (!replace) {
    return { ended: turn.ended, piece: turn.piece + delta }
  }
  const earlier = turn.ended.filter((piece) => piece.trim() !== '')
  if (earlier.length > 0 && earlier.every((piece) => delta.includes(piece.trim()))) {
    return { ended: [], piece: delta }
  }
  return { ended: turn.ended, piece: delta }
}

/** A tool call: the piece being written is ended, the next text is a new piece. */
export const withToolCall = (turn: TurnText): TurnText => (turn.piece.trim() === '' ? turn : { ended: [...turn.ended, turn.piece], piece: '' })

/** One frame of the turn's stream applied: text frames and tool calls move the pieces, every other frame leaves them. */
export const withFrame = (turn: TurnText, frame: AgentikoFrame): TurnText => {
  if (frame.kind === 'text') {
    return withText(turn, frame.delta, frame.replace === true)
  }
  return frame.kind === 'tool_call' ? withToolCall(turn) : turn
}
