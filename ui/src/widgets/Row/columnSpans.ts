/**
 * The antd Col spans of one Row item: `size` everywhere, each breakpoint field (`xs` … `xxl`) only in its own band of widths
 * (frontend#1539). antd applies a breakpoint span from that width UP, so `size: 12, xs: 24` drew the item at full width on every
 * screen. Here the breakpoint just above each one that is set gets `size` back, unless it is set itself: `xs: 24` holds below 576px,
 * and from `sm` up the item is `size` again.
 */
export const BREAKPOINTS = ['xs', 'sm', 'md', 'lg', 'xl', 'xxl'] as const

export type Breakpoint = typeof BREAKPOINTS[number]

export type ColumnSpans = Partial<Record<Breakpoint, number>> & { span: number }

export const columnSpans = (size: number, overrides: Partial<Record<Breakpoint, number | undefined>>): ColumnSpans => {
  const spans: ColumnSpans = { span: size }
  BREAKPOINTS.forEach((breakpoint, index) => {
    const own = overrides[breakpoint]
    if (typeof own === 'number') {
      spans[breakpoint] = own
      return
    }
    const below = index > 0 ? overrides[BREAKPOINTS[index - 1]] : undefined
    // The band of the one below ends here: from this width up the item is `size` again.
    if (typeof below === 'number') { spans[breakpoint] = size }
  })
  return spans
}
