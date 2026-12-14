import { describe, expect, it } from 'vitest'

import {
  DRAFT_RECORD_KEY,
  draftOwner,
  draftRecordConfigMap,
  draftRecordName,
  LABEL_OWNER,
  LABEL_PURPOSE,
  readDraftRecord,
  treeHash,
  type DraftRecordBody,
} from './draftRecord'

const body: DraftRecordBody = {
  files: { 'Chart.yaml': 'apiVersion: v2\nname: catalog-service\nversion: 0.1.0\n', 'values.yaml': '{}\n' },
  kind: 'blueprint',
  name: 'catalog-service',
  state: 'open',
  updatedAt: '2026-09-29T12:04:00Z',
  version: 1,
}

describe('draftOwner', () => {
  it('is a DNS-label-safe owner, the same rule the portal jq applies', () => {
    expect(draftOwner('admin')).toBe('admin')
    expect(draftOwner('Jordan.Lee@krateo.io')).toBe('jordan-lee-krateo-io')
    expect(draftOwner('--weird__name--')).toBe('weird-name')
    expect(draftOwner('x'.repeat(60))).toHaveLength(40)
  })

  it('is unknown with no username', () => {
    expect(draftOwner(undefined)).toBe('unknown')
    expect(draftOwner('___')).toBe('unknown')
  })
})

describe('draftRecordName', () => {
  it('is draft-<kind>-<owner>-<slug>, within 63 characters, never ending in -', () => {
    expect(draftRecordName('blueprint', 'admin', 'catalog-service')).toBe('draft-blueprint-admin-catalog-service')
    const long = draftRecordName('page', 'a'.repeat(40), 'b'.repeat(40))
    expect(long.length).toBeLessThanOrEqual(63)
    expect(long).toMatch(/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/)
  })

  it('gives each agent build its own record, suffixed with the build and still within 63 characters', () => {
    expect(draftRecordName('blueprint', 'admin', 'cnpg-postgres', 'eab8712bac8f4092')).toBe('draft-blueprint-admin-cnpg-postgres-eab8712b')
    expect(draftRecordName('blueprint', 'admin', 'cnpg-postgres', '47042cba17a4a8a2')).not.toBe(draftRecordName('blueprint', 'admin', 'cnpg-postgres', 'eab8712bac8f4092'))
    const long = draftRecordName('blueprint', 'a'.repeat(40), 'b'.repeat(40), 'eab8712bac8f4092')
    expect(long).toHaveLength(63)
    expect(long.endsWith('-eab8712b')).toBe(true)
    expect(long).toMatch(/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/)
  })
})

describe('treeHash', () => {
  it('is equal for equal trees, whatever the key order, and differs on any edit', () => {
    const same = treeHash(Object.fromEntries(Object.entries(body.files).reverse()))
    expect(treeHash(body.files)).toBe(same)
    expect(treeHash({ ...body.files, 'values.yaml': 'a: 1\n' })).not.toBe(same)
    expect(treeHash(body.files)).toMatch(/^[0-9a-f]{16}$/)
  })

  it('is the checkId the chart gate computes (core-provider-chart-gate tests/test_gate_tool.py CheckId)', () => {
    expect(treeHash({ 'Chart.yaml': 'apiVersion: v2\nname: cnpg-postgres\nversion: 0.1.0\n', 'templates/x.yaml': '{{ .Values.a | quote }}\t"q" \\ back', 'values.yaml': 'a: 1\n' })).toBe('eab8712bac8f4092')
    expect(treeHash({ 'templates/a.yaml': 'y', 'templates/ä.yaml': 'x', 'templates/😀.yaml': 'astral', 'templates/\uffff.yaml': 'bmp-high' })).toBe('471d82300498fbd2')
    expect(treeHash({})).toBe('741638a59fb65fc2')
  })
})

describe('the record ConfigMap', () => {
  it('round-trips through draftRecordConfigMap and readDraftRecord', () => {
    const cm = draftRecordConfigMap('krateo-preview', 'admin', body) as { metadata: { name: string; labels: Record<string, string> } }
    expect(cm.metadata.name).toBe('draft-blueprint-admin-catalog-service')
    expect(cm.metadata.labels[LABEL_PURPOSE]).toBe('draft-record')
    expect(cm.metadata.labels[LABEL_OWNER]).toBe('admin')
    expect(readDraftRecord(cm)).toEqual(body)
  })

  it('keeps an agent build in the body and names the record by it', () => {
    const built = { ...body, build: 'eab8712bac8f4092' }
    const cm = draftRecordConfigMap('krateo-preview', 'admin', built) as { metadata: { name: string } }
    expect(cm.metadata.name).toBe('draft-blueprint-admin-catalog-service-eab8712b')
    expect(readDraftRecord(cm)).toEqual(built)
    expect(readDraftRecord({ data: { [DRAFT_RECORD_KEY]: JSON.stringify({ ...body, build: 7 }) } })).toBeNull()
  })

  it('labels whether the tree is the one Preview rendered, for listings that cannot hash', () => {
    const label = (record: DraftRecordBody) => (draftRecordConfigMap('ns', 'admin', record) as { metadata: { labels: Record<string, string> } }).metadata.labels['krateo.io/draft-previewed']
    expect(label(body)).toBe('false')
    expect(label({ ...body, renderedHash: treeHash(body.files) })).toBe('true')
    expect(label({ ...body, renderedHash: treeHash({ ...body.files, 'values.yaml': 'a: 1\n' }) })).toBe('false')
  })

  it('reads anything that is not a restorable record as null, never a throw', () => {
    expect(readDraftRecord(null)).toBeNull()
    expect(readDraftRecord({ data: {} })).toBeNull()
    expect(readDraftRecord({ data: { [DRAFT_RECORD_KEY]: '{not json' } })).toBeNull()
    expect(readDraftRecord({ data: { [DRAFT_RECORD_KEY]: JSON.stringify({ ...body, version: 2 }) } })).toBeNull()
    expect(readDraftRecord({ data: { [DRAFT_RECORD_KEY]: JSON.stringify({ ...body, files: { a: 1 } }) } })).toBeNull()
  })
})
