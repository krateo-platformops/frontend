// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { pageDraftWidgets, readPageDraft } from '../../components/Agentiko/pageDraft'

import UnreadableFilesAlert from './UnreadableFilesAlert'

const FILES = {
  'templates/broken.yaml': 'kind: Flex\nmetadata:\n  name: [broken\n',
  'templates/comment.yaml': '# nothing here yet\n',
  'templates/good.yaml': 'kind: Flex\nmetadata:\n  name: page-orders\n',
  'templates/partial.yaml': 'spec:\n  widgetData: {}\n',
  'templates/templated.yaml': 'kind: Button\nmetadata:\n  name: {{ .Release.Name }}\n',
}

afterEach(cleanup)

describe('a page draft with files the builder cannot read', () => {
  it('keeps the widgets it can read and names every file it cannot, with why', () => {
    expect(pageDraftWidgets(FILES)).toHaveLength(1)
    expect(readPageDraft(FILES).unreadable.map(({ file, why }) => [file, why])).toEqual([
      ['templates/broken.yaml', 'yaml'],
      ['templates/partial.yaml', 'not-widget'],
      ['templates/templated.yaml', 'helm'],
    ])
  })

  it('says so on the page', () => {
    render(<UnreadableFilesAlert files={FILES} />)
    expect(screen.getByText('3 files of this draft can’t be read')).toBeTruthy()
    expect(screen.getByText(/^templates\/broken\.yaml: not valid YAML, line \d+$/)).toBeTruthy()
    expect(screen.getByText('templates/partial.yaml: not a widget, it has no kind or no metadata.name')).toBeTruthy()
  })

  it('shows no parser text, and a line only when there is one', () => {
    const { container } = render(<UnreadableFilesAlert files={FILES} />)
    expect(screen.getByText(/^templates\/broken\.yaml: not valid YAML, line \d+$/)).toBeTruthy()
    expect(container.textContent).not.toMatch(/flow collection|unexpected/)
  })

  it('raises no false alarm over the rest of a chart, another kind, or several documents in a file', () => {
    const good = {
      'Chart.yaml': 'name: orders\n',
      'README.md': '# orders',
      'templates/NOTES.txt': 'Installed {{ .Release.Name }}',
      'templates/_helpers.tpl': '{{ define "x" }}x{{ end }}',
      'templates/_parts.yaml': '{{ define "y" }}y{{ end }}',
      'templates/empty.yaml': '',
      'templates/other-kind.yaml': 'kind: ConfigMap\nmetadata:\n  name: extra\n',
      'templates/two.yaml': '---\nkind: Flex\nmetadata:\n  name: page-orders\n---\nkind: Button\nmetadata:\n  name: open\n---\n',
      'values.schema.json': '{}',
      'values.yaml': '{}',
    }
    expect(readPageDraft(good).unreadable).toEqual([])
    expect(pageDraftWidgets(good).map((cr) => cr.kind)).toEqual(['ConfigMap', 'Flex', 'Button'])
  })

  it('says how many more there are, and a press lists them all', () => {
    const many = Object.fromEntries(Array.from({ length: 33 }, (_, index) => [`templates/broken-${String(index).padStart(2, '0')}.yaml`, 'kind: [broken\n']))
    render(<UnreadableFilesAlert files={many} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(8)
    const more = screen.getByRole('button', { name: '… and 25 more' })
    expect(more.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(more)
    expect(screen.getAllByRole('listitem')).toHaveLength(33)
    expect(screen.getByRole('button', { name: 'Show fewer' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('says nothing when every file is read', () => {
    const { container } = render(<UnreadableFilesAlert files={{ 'templates/good.yaml': FILES['templates/good.yaml'] }} />)
    expect(container.textContent).toBe('')
  })
})
