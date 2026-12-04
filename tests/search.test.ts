import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { indexed, search } from '../src/core/search'
import { PAGE_SECTIONS } from '../src/searchindex'

const things = indexed([
  { title: 'Fight injuries', text: 'A fighter may be hurt.' },
  { title: 'Fighting', text: 'Fights, as in the fighting patch.' },
  { title: 'Home colours', words: 'uniform jersey' },
  { title: '3 on 3 or 4 on 4 overtime', text: "As today's NHL plays it." },
  { title: 'Clock', words: 'period length overtime seconds' },
  { title: 'Player photos', text: 'The boxes on the card, and the goalies.' },
])
const found = (typed: string) => search(things, typed, 10).map((thing) => thing.title)

describe('the search box', () => {
  it('finds by the start of words, a title before other words for it', () => {
    expect(found('overtime')).toEqual(['3 on 3 or 4 on 4 overtime', 'Clock'])
    expect(found('over len')).toEqual(['Clock'])
    expect(found('3-on-3')).toEqual(['3 on 3 or 4 on 4 overtime'])
    expect(found('fighting')).toEqual(['Fighting'])
  })

  it('takes plurals, American spellings, accents and apostrophes', () => {
    expect(found('jerseys')).toEqual(['Home colours'])
    expect(found('COLOR')).toEqual(['Home colours'])
    expect(found('box goalie')).toEqual(['Player photos'])
    expect(found('todays nhl')).toEqual(['3 on 3 or 4 on 4 overtime'])
    expect(found('Plâyer')).toEqual(['Player photos'])
  })

  it('finds nothing for a word that is nowhere, or for nothing typed', () => {
    expect(found('overtime zamboni')).toEqual([])
    expect(found('  ')).toEqual([])
  })

  it('names pages and sections as the editor does', () => {
    const folder = fileURLToPath(new URL('../src/', import.meta.url))
    const source = readdirSync(folder)
      .filter((name) => name.endsWith('.tsx') && !/^(searchindex|HelpPage|GuidesPage|FaqPage|FeaturesPage)/.test(name))
      .map((name) => readFileSync(folder + name, 'utf8'))
      .join('\n')
      .replace(/&rsquo;|’/g, "'")
    for (const { page, sections } of PAGE_SECTIONS) {
      if (page !== 'Team') expect(source, page).toContain(`'${page}'`)
      for (const [title] of sections) {
        // The uniform colours' headings are made of their names.
        const shown = [`>${title}<`, `'${title}'`].some((text) => source.includes(text)) || /^(Home|Away) colours$/.test(title)
        expect(shown, `${page}: ${title}`).toBe(true)
      }
    }
  })
})
