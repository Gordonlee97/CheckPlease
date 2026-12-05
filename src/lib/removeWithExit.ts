import { flushSync } from 'react-dom'

// Folds a list row away before it is removed. Without animation support, or with
// reduced motion, it goes at once.
export function removeWithExit(row: HTMLElement | null, remove: () => void) {
  if (!row?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return remove()
  // Nothing in a leaving row should take another tap
  row.inert = true
  const height = `${row.getBoundingClientRect().height}px`

  let removed = false
  const finish = () => {
    if (removed) return
    removed = true
    document.removeEventListener('click', finishBeforeClick, true)
    remove()
  }
  // Anything clicked meanwhile (Next, Back, Save) must see the row already gone,
  // so this runs ahead of that click's handler and renders before it
  const finishBeforeClick = () => flushSync(finish)
  document.addEventListener('click', finishBeforeClick, true)

  row.animate(
    [
      { height, opacity: 1, overflow: 'hidden' },
      { opacity: 0, translate: '-12px 0', offset: 0.6 },
      { height: '0px', paddingTop: '0px', paddingBottom: '0px', opacity: 0, translate: '-12px 0', overflow: 'hidden' },
    ],
    // Held at the end so the row can't flash back before React drops it
    { duration: 220, easing: 'ease', fill: 'forwards' },
  ).finished.then(finish, finish)
}
