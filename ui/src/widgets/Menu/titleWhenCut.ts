/**
 * A row whose label does not fit the rail ends in an ellipsis ("Revisione della piattaform…"), and a person
 * cannot read what it was. The row then carries the whole label as its title, so hovering or focusing it shows
 * it. A row whose label fits carries none: a tooltip that only repeats what is already there is noise. It is
 * decided when the row is met, not drawn once, because the rail's width changes (folding, the window).
 */
export const titleWhenCut = (row: Element | null, label: string | undefined): void => {
  if (!row || !label) { return }
  const content = row.querySelector<HTMLElement>('.ant-menu-title-content')
  if (content && content.scrollWidth > content.clientWidth) {
    row.setAttribute('title', label)
  } else if (row.getAttribute('title') === label) {
    row.removeAttribute('title')
  }
}
