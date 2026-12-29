/**
 * The chart's plain YAML files that cannot be read, named in the publish window.
 *
 * Only files that are YAML as written and that no earlier step refuses: values.yaml and what is under
 * crds/. A broken Chart.yaml is refused by the chart lint; templates are Go templates.
 *
 * Read the way Helm reads them, so that a file is named only when the released chart would not install:
 * Helm takes the FIRST document of values.yaml and ignores the rest, while every document
 * of a crds/ file is applied; a repeated key and an unknown tag are accepted.
 */
import { parseAllDocuments } from 'yaml'

export interface UnreadableChartFile {
  file: string
  /** Absent when the parser names none. */
  line?: number
}

const isCrdFile = (file: string): boolean => file.startsWith('crds/') && /\.(ya?ml|json)$/.test(file)

export const unreadableChartFiles = (files: Record<string, string>): UnreadableChartFile[] => Object.keys(files)
  .filter((file) => file === 'values.yaml' || isCrdFile(file))
  .sort()
  .flatMap((file) => {
    const parsed = parseAllDocuments(files[file], { uniqueKeys: false })
    const documents = Array.isArray(parsed) ? parsed : []
    const [error] = (isCrdFile(file) ? documents : documents.slice(0, 1)).flatMap((document) => document.errors)
    if (!error) {
      return []
    }
    const line = error.linePos?.[0].line
    return [line === undefined ? { file } : { file, line }]
  })
