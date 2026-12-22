import type { AgentikoFrame } from './types'

/**
 * The text of one turn. A turn is text pieces separated by tool calls: the model says something, calls a tool, says more; a new piece
 * starts with the first text after a tool call, and every piece stays, in order, one paragraph apart. The rules, none of them by length or
 * wording (a short text can be the real answer):
 *  - a text that appends goes on the piece being written;
 *  - a text that REPLACES (a message the model has finished) replaces only that piece, never an earlier one;
 *  - the artifact, the turn's definitive output, is compared with what is there, ignoring differences in whitespace: equal to the piece or
 *    to all the pieces together, or only a part of what is there, changes nothing; holding the pieces and more, it replaces them all;
 *    with no text yet it is the answer; anything else is a piece of its own.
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

const squash = (value: string): string => value.replace(/\s+/g, ' ').trim()

/** The artifact against the pieces already there. */
const withArtifact = (turn: TurnText, delta: string): TurnText => {
  const pieces = [...turn.ended, turn.piece].filter((piece) => piece.trim() !== '')
  if (pieces.length === 0) {
    return { ended: [], piece: delta }
  }
  const artifact = squash(delta)
  const all = squash(pieces.join(' '))
  if (artifact === '' || artifact === squash(turn.piece) || artifact === all || all.includes(artifact)) {
    return turn
  }
  if (pieces.every((piece) => artifact.includes(squash(piece)))) {
    return { ended: [], piece: delta }
  }
  return { ended: pieces, piece: delta }
}

/** A text frame: appended to the piece being written, replacing it, or the artifact. */
export const withText = (turn: TurnText, delta: string, replace: boolean, artifact = false): TurnText => {
  if (artifact) {
    return withArtifact(turn, delta)
  }
  return { ended: turn.ended, piece: replace ? delta : turn.piece + delta }
}

/** A tool call: the piece being written is ended, the next text is a new piece. */
export const withToolCall = (turn: TurnText): TurnText => (turn.piece.trim() === '' ? turn : { ended: [...turn.ended, turn.piece], piece: '' })

/** One frame of the turn's stream applied: text frames and tool calls move the pieces, every other frame leaves them. */
export const withFrame = (turn: TurnText, frame: AgentikoFrame): TurnText => {
  if (frame.kind === 'text') {
    return withText(turn, frame.delta, frame.replace === true, frame.artifact === true)
  }
  return frame.kind === 'tool_call' ? withToolCall(turn) : turn
}

/** The turns being written, by message id: what the provider keeps instead of one string per turn. */
export const createTurnTexts = () => {
  const turns = new Map<string, TurnText>()
  return {
    /** A frame of the turn applied; the text the turn has now. */
    apply: (id: string, frame: AgentikoFrame): string => {
      const turn = withFrame(turns.get(id) ?? emptyTurnText(), frame)
      turns.set(id, turn)
      return turnTextOf(turn)
    },
    clear: () => turns.clear(),
    delete: (id: string) => turns.delete(id),
    text: (id: string): string => turnTextOf(turns.get(id) ?? emptyTurnText()),
  }
}
