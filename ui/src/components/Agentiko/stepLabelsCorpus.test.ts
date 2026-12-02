/**
 * The run timeline's words, tool by tool, against the English they had before they were catalog messages.
 *
 * __fixtures__/step-labels-english.json was captured from the sentence-building code BEFORE it was
 * refactored: 580 distinct (tool, arguments) inputs over all 49 tools the agents bind (arguments present and
 * absent, namespaces, long values, repo sources, a hand-off with and without a request), each with the line,
 * detail and group key labelStep gave it and what a run of two of them folded into, plus the approval phrase
 * of every tool. Each case is run again and must come out byte for byte the same.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import { groupSteps } from './runSteps'
import { approvalIntent, labelStep } from './stepLabels'
import type { EvidenceEntry } from './types'

interface Captured {
  entry: EvidenceEntry
  label: { detail?: string; groupKey: string; namespace?: string; object?: string; text: string }
  fold: { detail?: string; text: string }[]
}

const captured = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'step-labels-english.json'), 'utf8')) as {
  approvals: Record<string, string>
  cases: Captured[]
  tools: string[]
}

/** What the capture stored: a field that was undefined is absent. */
const defined = <T extends object>(value: T): T => JSON.parse(JSON.stringify(value)) as T

describe('the timeline renders the English it had', () => {
  it('covers every tool the agents bind', () => {
    const covered = new Set(captured.cases.map((entry) => entry.entry.tool))
    expect(captured.tools.filter((tool) => !covered.has(tool))).toEqual([])
    expect(captured.tools).toHaveLength(49)
  })

  it.each(captured.cases.map((entry, index) => [`${entry.entry.tool} #${index}`, entry] as const))('%s', (_name, entry) => {
    const label = labelStep(entry.entry)
    expect(defined({ detail: label.detail, groupKey: label.groupKey, namespace: label.namespace, object: label.object, text: label.text })).toEqual(entry.label)
    const folded = groupSteps([entry.entry, { ...entry.entry, id: `${entry.entry.id}b` }], { live: false, paused: false })
    expect(folded.map((step) => defined({ detail: step.detail, text: step.text }))).toEqual(entry.fold)
  })

  it.each(Object.entries(captured.approvals))('approval phrase: %s', (tool, phrase) => {
    expect(approvalIntent(tool)).toBe(phrase)
  })
})
