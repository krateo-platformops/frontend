import { describe, expect, it, vi } from 'vitest'

import { exportFileName } from './exportFileName'
import { runExport } from './tableExportRun'

describe('exportFileName', () => {
  it.each([
    ['the header is not readable or not sent', null, 'export.csv'],
    ['no name in it', 'attachment', 'export.csv'],
    ['filename, quoted', 'attachment; filename="export-2026-12-28T0700Z.csv"', 'export-2026-12-28T0700Z.csv'],
    ['filename, bare', 'attachment; filename=pods.csv', 'pods.csv'],
    ['filename*', "attachment; filename*=UTF-8''citt%C3%A0.csv", 'città.csv'],
    ['filename* wins over filename', "attachment; filename=\"a.csv\"; filename*=UTF-8''b.csv", 'b.csv'],
    ['a broken filename* leaves filename', "attachment; filename=\"a.csv\"; filename*=UTF-8''%E0%A4%A", 'a.csv'],
    ['another charset in filename*', "attachment; filename*=latin1''b.csv", 'export.csv'],
    ['only the last path part', 'attachment; filename="../../etc/pods.csv"', 'pods.csv'],
    ['backslashes too', "attachment; filename*=UTF-8''..%5C..%5Cpods.csv", 'pods.csv'],
    ['encoded slashes', "attachment; filename*=UTF-8''..%2F..%2Fpods.csv", 'pods.csv'],
    ['no leading dots', 'attachment; filename=".hidden.csv"', 'hidden.csv'],
    ['no control characters', "attachment; filename*=UTF-8''po%00d%0As.csv", 'pods.csv'],
    ['nothing but the ending', 'attachment; filename=".csv"', 'export.csv'],
    ['another ending', 'attachment; filename="pods.exe"', 'export.csv'],
    ['the ending of another format', 'attachment; filename="pods.json"', 'export.csv'],
    ['a semicolon inside quotes', 'attachment; filename="a;b.csv"', 'a;b.csv'],
  ])('%s', (_what, header, expected) => {
    expect(exportFileName(header, 'export.csv')).toBe(expected)
  })
})

describe('runExport: the name the file is saved under', () => {
  const saved = async (headers: Record<string, string>) => {
    const deliver = vi.fn()
    const fetch = vi.fn(() => Promise.resolve(new Response('a,b\n', { headers, status: 200 })))
    await runExport('http://snowplow/export', null, 'csv', 'export.csv', { deliver, fetch })
    return (deliver.mock.calls[0] as [Blob, string] | undefined)?.[1]
  }

  it('is the server’s when it gives one, and ours otherwise', async () => {
    expect(await saved({ 'Content-Disposition': 'attachment; filename="export-2026-12-28T0700Z.csv"' })).toBe('export-2026-12-28T0700Z.csv')
    expect(await saved({})).toBe('export.csv')
  })
})
