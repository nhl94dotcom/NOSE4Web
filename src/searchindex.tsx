import type { ComponentType } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { isGenesis94 } from './core/games'
import { GENESIS_HACK_GROUPS, SNES_HACK_GROUPS } from './core/hackgroups'
import { fewerSkaterLinesFor, HACK_TITLES, hacksSupported } from './core/hacks'
import { genesisHackSummary, snesHackSummary } from './core/hacksheet'
import { NHL95_HACK_SECTIONS, NHL95_HACK_TEXTS, NHL95_HACK_TITLES, nhl95HacksSupported, NO_NHL95_HACKS } from './core/nhl95hacks'
import { emptyLineSlots } from './core/lines'
import { photosSupported } from './core/photos'
import { pictureKinds } from './core/pictureset'
import type { RomProject } from './core/rom'
import { snesPhotosSupported } from './core/snesphotos'
import { indexed, type Indexed, type Searchable } from './core/search'
import { detectSnesHacks, SNES_HACK_TITLES, snesHackShown } from './core/sneshacks'
import { websiteRosterSupported } from './core/websiteroster'
import { FaqPage } from './FaqPage'
import { GuidesPage } from './GuidesPage'
import { HelpPage } from './HelpPage'
import { plainText, type Place } from './places'

// What the search box finds: the pages and their sections (listed here, with the other words people use for them), the
// hacks this ROM can have, and every paragraph of Help, the walkthroughs and the FAQ.

export interface SearchEntry extends Searchable {
  group: 'Pages' | 'Hacks' | 'Help'
  // Where it is, shown under its title.
  where: string
  place: Place
  // Shown with a help answer: the paragraph the words are in.
  snippet?: string
}

// A page's section: its title as on the page, other words for it, and the ROMs that have it.
type Section = [title: string, words: string, has?: (project: RomProject) => boolean]
const genesis = (p: RomProject) => p.game.platform === 'genesis'
const genesis94 = (p: RomProject) => isGenesis94(p.game)
const snes = (p: RomProject) => p.game.platform === 'snes'
const not95 = (p: RomProject) => p.game.edition !== 95

// The pages are named as in the list on the left; 'Team' is the page of the team last looked at.
export const PAGE_SECTIONS: { page: string; words: string; sections: Section[]; has?: (project: RomProject) => boolean }[] = [
  {
    page: 'Team',
    words: 'teams roster players edit',
    sections: [
      ['Goalies', 'roster goaltender ratings attributes jersey number name'],
      ['Skaters', 'roster players ratings attributes jersey number name weight speed add player'],
      ['Lines', 'line changes forwards defence power play penalty kill pp pk nlc sc1 sc2 chk extra attacker shootout shooters'],
      ['Home colours', 'uniform jersey color palette'],
      ['Away colours', 'uniform jersey color palette road visitor'],
      ['Logos and banners', 'logo picture image import png centre ice center menu', genesis],
      ['Logos', 'logo picture image import png centre ice center', snes],
      ['Banner lettering', 'banner text name font', genesis94],
      ['Menu banner colours', 'banner stripes color', (p) => genesis94(p) || (p.graphicsSupported && pictureKinds(p).includes('menuBanner'))],
      ['Name banner colours', 'banner name color', snes],
      ['Score logo', 'scoreboard score box logo', not95],
      ['Player photos', 'photo picture face portrait headshot card', (p) => (snes(p) ? snesPhotosSupported(p) : photosSupported(p))],
      ['Organ songs', 'music song home team'],
      ['Copy to another team', 'duplicate logos colours'],
      ['More roster tools', 'roster card picture png quick edit keys reset'],
    ],
  },
  {
    page: 'Game settings',
    words: 'options menu setup defaults',
    sections: [
      ['Main menu starting choices', 'default options play mode teams in the menu period length penalties line changes fewer teams'],
      ['Clock', 'period length minutes overtime seconds shootout time'],
      ['Playoff draws', 'playoffs bracket matchups seeds round 2 eight 8 teams small league'],
      ['Computer pulls its goalie', 'pulled goalie empty net', snes],
      ["Ron Barr's matchup screen text", 'scouting report announcer', (p) => p.settings.scouting != null],
      ['Rule messages', 'penalty names text referee minutes'],
      ['Title screen credits', 'credits text intro', (p) => p.settings.credits != null],
      ['Title screen picture', 'title logo intro image', genesis],
      ['Main menu background', 'menu picture image', (p) => genesis94(p) || snes(p)],
      ['Splash screen', 'intro image start ea', genesis94],
      ['Stanley Cup screen', 'cup trophy champion winner image in game skating sprite', genesis94],
      ['Announcer picture', 'ron barr photo face', not95],
    ],
  },
  {
    page: 'Music',
    words: 'songs sound midi organ',
    sections: [
      ['Organ songs', 'midi song faceoff import'],
      ['Game music', 'title music menu song midi'],
      ['Pre-game songs', 'matchup scouting report music', genesis],
      ['Goal sounds', 'goal horn siren', genesis],
    ],
  },
  { page: 'Hacks', words: 'fixes bugs patches options gameplay smozrom cheats', sections: [] },
  {
    page: 'Rink colours',
    words: 'ice arena boards color',
    sections: [
      ['Ice', 'ice colour lines', genesis],
      ['Arena', 'boards crowd stands color', genesis],
      ["Each home team's rink colours", 'per team home ice boards', genesis94],
      ["Each home team's crowd colours", 'fans crowd stands', (p) => !genesis94(p)],
      ['The whole rink', 'ads boards advertising benches penalty box import png rink picture theme outdoor fans', genesis],
      ['Side-on scoreboard', 'horizontal scoreboard replay', genesis94],
    ],
  },
  {
    page: 'League',
    words: 'compare rankings standings strength',
    sections: [
      ['Find a player', 'search name who plays where'],
      ['How the teams compare', 'team ratings ranking strength overall'],
      ['Two teams side by side', 'matchup compare'],
      ['League balance', 'parity fair strength even'],
      ['Schedule maker', 'fixtures calendar games season'],
    ],
  },
  { page: 'Trade', words: 'swap exchange free agents sign release waivers', sections: [] },
  { page: 'Bulk changes', words: 'every player all teams at once mass edit', sections: [['One attribute for many players', 'raise lower cap ratings weight base era'], ['Move teams', 'order of the teams swap', not95], ['Overall shown', 'team rating matchup screen', (p) => p.teams.some((team) => team.shownOverall !== undefined)], ['Generic player pictures', 'photos faces generic remove real pictures', (p) => photosSupported(p)],['Lines for every team', 'all lines best lines'], ['Home and away', 'home ice advantage']] },
  { page: 'Import a team', words: 'copy from another rom bring in every team at once all rosters whole league', sections: [] },
  { page: 'Real NHL season', words: 'historical year real rosters players ratings 1967 2024', sections: [] },
  { page: 'New season', words: 'start next season rollover name', sections: [] },
  { page: 'Box scores', words: 'qr code scan screenshot game stats result', sections: [] },
  { page: 'Spreadsheet files', words: 'csv excel workbook export import table', sections: [['Excel workbook', 'xlsx'], ['CSV files', 'export import'], ['League website players file', 'website upload', (p) => websiteRosterSupported(p.game)]] },
  { page: 'Picture files', words: 'logos photos banners export import zip png every picture', sections: [] },
  { page: 'Project file', words: 'save work backup open continue', sections: [] },
  { page: 'Check ROM', words: "problems errors warnings league's rules limits validate", sections: [] },
  { page: 'Changes', words: 'report what changed history log', sections: [] },
  { page: 'Compare ROMs', words: 'difference between two roms diff', sections: [] },
  { page: 'Features list', words: 'what can it do', sections: [] },
  { page: 'Walkthroughs', words: 'how to guide steps tutorial', sections: [] },
  { page: 'FAQ', words: 'questions answers help', sections: [] },
  { page: 'Help', words: 'manual how to use instructions', sections: [] },
]

function pageEntries(project: RomProject, pages: string[]): SearchEntry[] {
  return PAGE_SECTIONS.filter(({ page }) => page === 'Team' || pages.includes(page)).flatMap(({ page, words, sections }) => {
    const where = page === 'Team' ? "Each team's page" : page
    return [
      ...(page === 'Team' ? [] : [{ group: 'Pages' as const, title: page, words, where: 'Page', place: { page } }]),
      ...sections
        .filter(([, , has]) => !has || has(project))
        .map(([title, more]) => ({ group: 'Pages' as const, title, words: `${more} ${page}`, where, place: { page, find: [`=${title}`] } })),
    ]
  })
}

function hackEntries(project: RomProject): SearchEntry[] {
  const entry = (id: string, section: string, key: string, title: string, text: string): SearchEntry => ({
    group: 'Hacks',
    title,
    words: section,
    text,
    where: `Hacks, ${section}`,
    snippet: text,
    place: { page: 'Hacks', find: [`#hack-${key}`, `#hacks-${id}`] },
  })
  if (nhl95HacksSupported(project.game)) {
    return NHL95_HACK_SECTIONS.flatMap((section) =>
      section.hacks
        .filter((hack) => hack !== 'fightingArcade')
        .map((hack) => {
          const text = NHL95_HACK_TEXTS[hack]
          return entry(section.id, section.title, hack, NHL95_HACK_TITLES[hack], typeof text === 'string' ? text : text(NO_NHL95_HACKS))
        }),
    )
  }
  if (project.game.platform === 'snes') {
    const state = detectSnesHacks(project.bytes)
    return SNES_HACK_GROUPS.flatMap((group) =>
      group.hacks
        .filter((hack) => !state.notOffered?.[hack] && snesHackShown(hack, state.choices))
        .map((hack) => entry(group.id, group.title, hack, SNES_HACK_TITLES[hack], snesHackSummary(hack))),
    )
  }
  if (!hacksSupported(project.game)) return []
  // Shown only where the ROM plays fewer skaters.
  const fewer = fewerSkaterLinesFor(emptyLineSlots(project.teams)[0]) !== 0
  return GENESIS_HACK_GROUPS.flatMap((group) =>
    group.hacks.filter((key) => key !== 'fewerSkaterLines' || fewer).map((key) => entry(group.id, group.title, key, HACK_TITLES[key], genesisHackSummary(key))),
  )
}

// The pages to read, as they are on the page, so what is found can be gone to: made once, off the page.
function readPage(page: string, Page: ComponentType): SearchEntry[] {
  const place = document.createElement('div')
  const root = createRoot(place)
  flushSync(() => root.render(<Page />))
  const entries: SearchEntry[] = []
  let heading = ''
  let at: string[] = []
  for (const element of place.querySelectorAll('h3, h4, dt, p, li, dd, tr')) {
    if (element.matches('h3, h4, dt')) {
      heading = plainText(element)
      at = element.id ? [`#${element.id}`] : [`=${heading}`]
      continue
    }
    // Before the first heading: the page's contents. A list item with a list in it is read by its items.
    if (heading === '' || element.querySelector('li, p')) continue
    const text = element.matches('tr') ? [...element.children].map(plainText).join(': ') : plainText(element)
    if (text === '') continue
    entries.push({ group: 'Help', title: heading, text, where: page, snippet: text, place: { page, find: [...(element.matches('tr') ? [] : [`=${text}`]), ...at] } })
  }
  root.unmount()
  return entries
}

let help: Indexed<SearchEntry>[] = []

// Once, before the first search, and not while a page is being drawn: the pages to read are drawn here too.
export function readHelp(): void {
  if (help.length === 0) help = indexed([...readPage('FAQ', FaqPage), ...readPage('Walkthroughs', GuidesPage), ...readPage('Help', HelpPage)])
}

export interface SearchIndex {
  pages: Indexed<SearchEntry>[]
  hacks: Indexed<SearchEntry>[]
  help: Indexed<SearchEntry>[]
}

// `pages`: the names of the pages this ROM has.
export function searchIndex(project: RomProject, pages: string[]): SearchIndex {
  return { pages: indexed(pageEntries(project, pages)), hacks: pages.includes('Hacks') ? indexed(hackEntries(project)) : [], help }
}
