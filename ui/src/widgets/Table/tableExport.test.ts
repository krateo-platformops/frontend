/**
 * `buildExportRequest` — the two 400s snowplow has, and the cases it deliberately allows.
 *
 * These pin snowplow's contract as of #980/1.12.62, confirmed with that session rather than read
 * off a docs page. The two refusals are the only ones, so everything else here asserts that a
 * shape which LOOKS suspicious is sent anyway.
 */
import { describe, expect, it } from 'vitest'

import { buildExportRequest, EXPORT_PATH, exportFilename } from './tableExport'

const column = (valueKey: string, title = valueKey) => ({ title, valueKey })
const paramsOf = (query: string) => new URLSearchParams(query)

describe('the two shapes snowplow answers 400 to are never sent', () => {
  it('sends header and fields TOGETHER, with equal counts', () => {
    const request = buildExportRequest([column('name'), column('phase')], 'csv')!
    const params = paramsOf(request.params)
    expect(params.getAll('header')).toHaveLength(params.get('fields')!.split(',').length)
    expect(params.get('fields')).toBe('name,phase')
    expect(params.getAll('header')).toEqual(['name', 'phase'])
  })

  it('still sends a header for a column with an EMPTY title, so the counts stay equal', () => {
    // Dropping the empty one would make 2 fields and 1 header: a 400 for the whole request.
    const request = buildExportRequest([column('name'), { title: '', valueKey: 'phase' }], 'csv')!
    const params = paramsOf(request.params)
    expect(params.get('fields')).toBe('name,phase')
    expect(params.getAll('header')).toEqual(['name', ''])
  })

  it('returns null rather than a header-less request when no column names a cell', () => {
    expect(buildExportRequest([], 'csv')).toBeNull()
    expect(buildExportRequest(undefined, 'csv')).toBeNull()
    expect(buildExportRequest([{ title: 'Decorative' } as never], 'csv')).toBeNull()
  })

  it('skips a column with no valueKey but keeps the rest aligned', () => {
    const request = buildExportRequest([column('name'), { title: 'Spacer' } as never, column('phase')], 'csv')!
    const params = paramsOf(request.params)
    expect(params.get('fields')).toBe('name,phase')
    expect(params.getAll('header')).toEqual(['name', 'phase'])
  })
})

describe('what it sends ANYWAY, because snowplow allows it', () => {
  it('sends DUPLICATE titles — two columns may legitimately share a label', () => {
    const request = buildExportRequest([column('created', 'Age'), column('createdRaw', 'Age')], 'csv')!
    expect(paramsOf(request.params).getAll('header')).toEqual(['Age', 'Age'])
  })

  it('sends a REPEATED valueKey — a raw and a formatted view of one cell are two columns', () => {
    const request = buildExportRequest([column('created', 'Age'), column('created', 'Created at')], 'csv')!
    const params = paramsOf(request.params)
    expect(params.get('fields')).toBe('created,created')
    expect(params.getAll('header')).toEqual(['Age', 'Created at'])
  })
})

describe('format-specific parameters', () => {
  it('sends title ONLY for pdf, where it is the only format that reads it', () => {
    expect(paramsOf(buildExportRequest([column('name')], 'pdf', 'Pods')!.params).get('title')).toBe('Pods')
    expect(paramsOf(buildExportRequest([column('name')], 'csv', 'Pods')!.params).get('title')).toBeNull()
    expect(paramsOf(buildExportRequest([column('name')], 'json', 'Pods')!.params).get('title')).toBeNull()
  })

  it('sends no title for pdf when there is none, rather than an empty one', () => {
    expect(paramsOf(buildExportRequest([column('name')], 'pdf')!.params).get('title')).toBeNull()
  })

  it('always names the format and the path', () => {
    const params = paramsOf(buildExportRequest([column('name')], 'json')!.params)
    expect(params.get('format')).toBe('json')
    expect(params.get('path')).toBe(EXPORT_PATH)
  })
})

describe('the jq path', () => {
  /*
   * THESE ARE STRING ASSERTIONS AND THAT IS THEIR LIMIT. An earlier version of this block asserted
   * the same two things while the expression was wrong twice over — it read the `/call` body as a
   * bare array when it is the resolved widget object, and its `//` chain dropped a boolean `false`.
   * A wrong root satisfies both of these happily, so they cannot be the guard.
   *
   * The real guard EVALUATES it against a realistic body with a real gojq, in
   * `builder-gate/test/exportPath.test.ts` — builder-gate has `jqcheck`, this suite has no jq.
   * What is left here is a cheap check that the expression still addresses cells by key.
   */
  it('addresses cells by valueKey rather than by position', () => {
    expect(EXPORT_PATH).toContain('(.valueKey)')
    expect(EXPORT_PATH).not.toMatch(/\.\[\d\]/)
  })

  it('reads the resolved widget envelope, not a bare array', () => {
    expect(EXPORT_PATH).toContain('.status.widgetData.dataSource')
  })

  it('does not use a // chain, which treats a boolean false as absent', () => {
    expect(EXPORT_PATH).not.toContain('//')
    expect(EXPORT_PATH).toContain('select(. != null)')
  })
})

describe('exportFilename', () => {
  it('uses the format as the extension', () => {
    expect(exportFilename('csv')).toBe('export.csv')
    expect(exportFilename('pdf', 'Pod sizing')).toBe('Pod-sizing.pdf')
  })

  it('never produces a path or a hidden file from a widget-supplied name', () => {
    expect(exportFilename('csv', '../../etc/passwd')).toBe('etc-passwd.csv')
    expect(exportFilename('csv', '...')).toBe('export.csv')
    expect(exportFilename('csv', '')).toBe('export.csv')
  })
})

describe('what a file can hold is what the table draws', () => {
  it('names only the columns the table declares: a helper cell a row carries (a flag, a reason key) has no column, so it is never a field of the file', () => {
    const columns = [column('name'), column('phase'), { title: 'Hidden on purpose', valueKey: 'internalId', notExported: true }]
    const request = buildExportRequest(columns as never, 'csv')!
    expect(request.fields).toEqual(['name', 'phase'])
    expect(paramsOf(request.params).get('fields')).toBe('name,phase')
    for (const helper of ['canPause', 'writeBlockKey', 'apiVersion', 'resource', 'internalId']) {
      expect(request.fields).not.toContain(helper)
    }
  })
})
