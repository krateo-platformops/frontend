import { describe, expect, it } from 'vitest'

import { unreadableChartFiles } from './publishUnreadable'

const BAD = 'a:\n  b: [1,\n'
const CRD = 'apiVersion: apiextensions.k8s.io/v1\nkind: CustomResourceDefinition\nmetadata:\n  name: x.example.org\n'
const names = (files: Record<string, string>) => unreadableChartFiles(files).map(({ file }) => file)

describe('unreadableChartFiles', () => {
  it('names a broken values.yaml with its line', () => {
    const [found] = unreadableChartFiles({ 'values.yaml': 'a: 1\nb:\n\tc: 2\n' })
    expect(found).toEqual({ file: 'values.yaml', line: 3 })
  })

  it('names a broken crds file, and a broken later document of one', () => {
    expect(names({ 'crds/a.yaml': CRD + BAD })).toEqual(['crds/a.yaml'])
    const [found] = unreadableChartFiles({ 'crds/a.yaml': `${CRD}---\n${BAD}` })
    expect(found.file).toBe('crds/a.yaml')
    expect(found.line).toBeGreaterThan(5)
  })

  it('reads several good documents, and only the first one of values.yaml, as Helm does', () => {
    expect(names({ 'crds/a.yaml': `${CRD}---\n${CRD}`, 'values.yaml': `a: 1\n---\n${BAD}` })).toEqual([])
  })

  it('accepts what Helm accepts', () => {
    expect(names({
      'crds/empty.yaml': '',
      'values.yaml': 'a: !foo bar\na: 2\n',
    })).toEqual([])
  })

  it('never looks at a template, at Chart.yaml (the lint refuses it earlier), nor at another file', () => {
    expect(names({
      'Chart.yaml': BAD,
      'README.md': BAD,
      'templates/cm.yaml': '{{- if .Values.a }}\nname: {{ .Release.Name }}-x\n{{- end }}\n',
      'templates/crds/a.yaml': BAD,
    })).toEqual([])
  })
})
