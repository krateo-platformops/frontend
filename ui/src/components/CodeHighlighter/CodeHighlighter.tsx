import type { ComponentProps } from 'react'
import json from 'react-syntax-highlighter/dist/esm/languages/hljs/json'
import yaml from 'react-syntax-highlighter/dist/esm/languages/hljs/yaml'
import SyntaxHighlighter from 'react-syntax-highlighter/dist/esm/light'

import ScrollRegion from '../ScrollRegion'

/**
 * THE ONE CODE HIGHLIGHTER, with exactly the languages the portal shows.
 *
 * `react-syntax-highlighter`'s default entry registers all 195 highlight.js languages (about 0.85 MB of the first program, 0.29 MB
 * gzipped, measured on frontend 532aab174), and the portal shows two: YAML (the YAML viewer, the YAML blocks, the preview) and JSON (the
 * form editor's schema). This is the light build with those two registered. Every caller imports THIS, never the package, so a third
 * language is added HERE, on purpose (and a test pins that the set is what the code shows).
 *
 * AN UNKNOWN LANGUAGE IS PLAIN TEXT. The light build guesses a language from the registered ones when it is handed one it does not know,
 * which would colour text as YAML that is not; the package's `text` language draws it unhighlighted instead.
 */
SyntaxHighlighter.registerLanguage('yaml', yaml)
SyntaxHighlighter.registerLanguage('json', json)

/** The languages registered above. */
export const HIGHLIGHTED_LANGUAGES: readonly string[] = ['json', 'yaml']

type Props = ComponentProps<typeof SyntaxHighlighter> & {
  /** What the code is (a file's path, a field's label): the name of the block while it scrolls (ScrollRegion). */
  label: string
}

/** The package draws the block with this in place of a plain `<pre>`, and hands it every prop it does not know, `label` among them. */
const CodePre = (props: ComponentProps<typeof ScrollRegion>) => <ScrollRegion {...props} as='pre' />

const CodeHighlighter = ({ language, ...rest }: Props) => (
  <SyntaxHighlighter {...rest} PreTag={CodePre} language={language && HIGHLIGHTED_LANGUAGES.includes(language) ? language : 'text'} />
)

export default CodeHighlighter
