import { useCallback, useEffect, useState } from 'react'

/**
 * Whether a bar pinned to the bottom of a scrolling page (`position: sticky`) is, right now, drawn over
 * content that has scrolled beneath it. A bar that sits where it would anyway, because nothing scrolls, needs
 * no line or shadow to part it from anything: they say "there is more under me", and there is not.
 *
 * A zero-height sentinel is put where the bar would stand with no sticking, right after it. While that point is
 * on screen the bar is in its place; once it has scrolled out below the window, the bar is floating over what
 * is left. `sentinel` is the callback ref of that element, or undefined when the browser cannot observe it
 * (the bar then has no line or shadow).
 */
export const useBarSticks = (): { sentinel: ((element: HTMLElement | null) => void) | undefined; sticks: boolean } => {
  const supported = typeof IntersectionObserver !== 'undefined'
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const [sticks, setSticks] = useState(false)
  const sentinel = useCallback((element: HTMLElement | null) => { setTarget(element) }, [])
  useEffect(() => {
    if (!target || !supported) { return undefined }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) { setSticks(!entry.isIntersecting) }
    })
    observer.observe(target)
    return () => { observer.disconnect() }
  }, [target, supported])
  return { sentinel: supported ? sentinel : undefined, sticks }
}
