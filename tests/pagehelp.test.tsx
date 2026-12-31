import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { GUIDE_TITLES, HELP_TITLES } from '../src/contents'
import { GuidesPage } from '../src/GuidesPage'
import { HelpPage } from '../src/HelpPage'
import { PageHelp } from '../src/PageHelp'

const text = (html: string) => html.replaceAll('&#x27;', "'").replaceAll('&amp;', '&')
const headings = (html: string, kind: string) =>
  Object.fromEntries([...text(html).matchAll(new RegExp(`<h[34] id="${kind}-([a-z0-9-]+)">([^<]*)</h[34]>`, 'g'))].map((m) => [m[1], m[2]]))

it('lists every section of Help and the walkthroughs by its heading, so the pages’ links go somewhere', () => {
  expect(headings(renderToStaticMarkup(<HelpPage />), 'help')).toEqual(HELP_TITLES)
  expect(headings(renderToStaticMarkup(<GuidesPage />), 'guide')).toEqual(GUIDE_TITLES)
})

it('links to the sections named, and leaves the walkthroughs out where there are none', () => {
  const both = text(renderToStaticMarkup(<PageHelp help={['realseason']} guides={['season', 'ratings']} />))
  expect(both).toContain('Help: <a href="#help-realseason">Real NHL season</a>')
  expect(both).toContain('Walkthroughs: <a href="#guide-season">A bigger job: a ROM of a real NHL season (1987-88)</a> · <a href="#guide-ratings">')
  expect(renderToStaticMarkup(<PageHelp help={['photos']} />)).not.toContain('Walkthrough')
})
