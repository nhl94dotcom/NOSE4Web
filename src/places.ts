import { createContext } from 'react'

// Places in the editor to go to: a page, and what on it to show. The search box goes to them, and so do the notes
// that point from one page to another.
export interface Place {
  // The page's name in the list on the left, or a team's number.
  page: string | number
  // What to show on it, the first of these found: "#id" an element's id, "=text" the heading or paragraph that reads
  // so (a heading without a count at its end). The page's top where left out.
  find?: string[]
}

export const GoToPlace = createContext<(place: Place) => void>(() => {})

// The event that opens the tab (useSectionTabs) and unfolds the section (useCollapsibleSections) an element is in.
export const REVEAL = 'nose4web:reveal'

// A page is loaded as it is first opened, so what to show may take a moment to be there.
const WAIT_MS = 5000
const STEP_MS = 40
const HEADINGS = 'h2, h3, h4, dt, summary'
const BLOCKS = 'p, li, dd, td'

export const plainText = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim()

function findIn(main: Element, wanted: string): Element | null {
  if (wanted.startsWith('#')) {
    const element = document.getElementById(wanted.slice(1))
    return element && main.contains(element) ? element : null
  }
  const text = wanted.slice(1)
  const heading = [...main.querySelectorAll(HEADINGS)].find((h) => plainText(h).replace(/ \([^)]*\)$/, '') === text || plainText(h) === text)
  return heading ?? [...main.querySelectorAll(BLOCKS)].find((block) => plainText(block) === text) ?? null
}

let showing = 0

export function showOnPage(find: string[]): void {
  const turn = ++showing
  const until = Date.now() + WAIT_MS
  const look = () => {
    if (turn !== showing) return
    const main = document.querySelector('.body > main')
    const element = main && find.map((wanted) => findIn(main, wanted)).find((found) => found !== null)
    if (!element) {
      if (Date.now() < until) window.setTimeout(look, STEP_MS)
      return
    }
    document.dispatchEvent(new CustomEvent(REVEAL, { detail: element }))
    for (let up = element.parentElement; up; up = up.parentElement) if (up instanceof HTMLDetailsElement) up.open = true
    // Once the tab has been laid out.
    window.requestAnimationFrame(() => {
      element.classList.add('place-shown')
      // A heading at the top, with what it heads under it; a player or a paragraph with what is around it.
      element.scrollIntoView({ block: element.matches(HEADINGS) ? 'start' : 'center' })
      window.setTimeout(() => element.classList.remove('place-shown'), 2500)
    })
  }
  window.setTimeout(look, STEP_MS)
}
