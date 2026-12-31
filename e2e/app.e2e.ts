import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, test, type Download, type Locator, type Page } from '@playwright/test'
import { checkProject } from '../src/core/check'
import { colorRgb, nearestColorWord } from '../src/core/color'
import { readMidi } from '../src/core/genesismusic'
import { menuLogo, menuLogoPalette, rinkLogo } from '../src/core/graphics'
import { buildRom, openRom as readRom } from '../src/core/rom'
import { applyHacks, detectHacks, NO_HACKS, putRomBot } from '../src/core/hacks'
import { romBotVersions } from '../src/core/rombot'
import { detectNhl95Hacks } from '../src/core/nhl95hacks'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { snesBlockColours } from '../src/core/snesblockcolours'
import { NO_SNES_PICTURE_EDITS, snesCentreIce, snesLogo } from '../src/core/snespictures'
import { currentSnesPicture } from '../src/core/snespictureset'
import { createZip, readZip } from '../src/core/zip'

// Most of these need a ROM, which is copyrighted and not part of the project.
// They run when your own copy of NHL 94, named nhl94.bin, is in the folder
// above the project, and are skipped otherwise.
const romPath = resolve(process.cwd(), '..', 'nhl94.bin')
const hasRom = existsSync(romPath)

const romPicker = (page: Page) => page.locator('input[type=file][accept*=".bin"]').first()
// A team is chosen from the list at the top of the team page, which Teams in the nav opens.
const teamList = (page: Page) => page.locator('main').getByRole('combobox', { name: 'Team', exact: true })
const team = (page: Page, name: string) => ({
  click: async () => {
    if (!(await teamList(page).isVisible())) await page.locator('nav').getByRole('button', { name: 'Teams', exact: true }).click()
    await teamList(page).selectOption({ label: name })
  },
})
// The other pages' entries in the nav.
const pageEntries = (page: Page) => page.locator('nav > button, nav .nav-help button')
const entry = (page: Page, name: string | RegExp) => page.locator('nav').getByRole('button', { name })
const rows = (page: Page, table: 'Goalies' | 'Skaters') =>
  page.locator('section').filter({ has: page.getByRole('heading', { name: table, exact: true }) }).locator('tbody tr')
const nameOf = (row: Locator) => row.locator('input.name')
const tick = (row: Locator) => row.locator('input[type=checkbox]').check()
// The Roster tab's rarer tools (roster card, reset, quick edit keys) are folded under More roster tools.
async function moreRosterTools(page: Page) {
  const more = page.locator('details.more-tools')
  if (!(await more.evaluate((d) => (d as HTMLDetailsElement).open))) await more.locator('summary').click()
}

async function openRom(page: Page) {
  await page.goto('/')
  await romPicker(page).setInputFiles(romPath)
  await expect(teamList(page).locator('option')).toHaveCount(28)
  await expect(pageEntries(page)).toHaveCount(22)
}

async function downloadFrom(page: Page, button: Locator): Promise<Download> {
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  return download
}

// Clicks a download button that should download nothing (its question answered Cancel): true if a download came anyway.
async function downloadedAnyway(page: Page, button: Locator): Promise<boolean> {
  const came = page.waitForEvent('download', { timeout: 1500 }).then(
    () => true,
    () => false,
  )
  await button.click()
  return came
}

// A Hacks page's guard for a choice not applied yet: the bar, the notice on other pages, and a download that asks
// first (Cancel downloads nothing; OK applies it, then downloads). Gives back the ROM downloaded with it in.
async function guardsHackChoice(page: Page, choice: Locator, value: string): Promise<Buffer> {
  const bar = page.locator('main .pending-bar')
  await expect(bar).toBeHidden()
  await choice.selectOption(value)
  await expect(bar).toContainText('1 change not applied yet.')
  await entry(page, 'Teams').click()
  const notice = page.locator('.pending-notice')
  await expect(notice).toContainText('The Hacks page has 1 change not applied yet.')
  await entry(page, 'Help').click()
  await expect(notice).toBeVisible()
  await notice.getByRole('button', { name: 'Go to Hacks' }).click()
  await expect(choice).toHaveValue(value)
  await expect(bar).toContainText('1 change not applied yet.')
  let asked = ''
  page.once('dialog', (dialog) => {
    asked = dialog.message()
    void dialog.dismiss()
  })
  expect(await downloadedAnyway(page, page.getByRole('button', { name: 'Download ROM' }))).toBe(false)
  expect(asked).toContain('1 change not applied yet')
  await expect(bar).toBeVisible()
  page.once('dialog', (dialog) => void dialog.accept())
  const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
  await expect(bar).toBeHidden()
  await expect(choice).toHaveValue(value)
  return readFileSync(await download.path())
}

// A picture of a page or a part of it, to look at: taken only when the environment variable SHOTS is set, into
// test-results/shots (which Playwright empties at its next run).
async function shoot(of: Page | Locator, options: { path: string; fullPage?: boolean }): Promise<void> {
  if (process.env.SHOTS) await of.screenshot(options)
}

// What goes wrong on the pages from here on. A page that cannot be drawn says so under a heading of its own
// (PageErrorBoundary) and in the console, so a test going from page to page has to look here.
function watchErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
  return errors
}

// The header's free room, as a whole count: "0 bytes free" and not "934 bytes free".
const bytesFree = (count: number) => new RegExp(`(^|\\D)${count} bytes free`)

// Pages show one section at a time, chosen by tabs; most tests work on the whole page, as the All tab shows it, as
// when one browser chooses it for every page. (Set only where nothing is stored, so a test can store its own.)
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try {
      if (localStorage.getItem('nose4web.sectionTabs') === null) localStorage.setItem('nose4web.sectionTabs', JSON.stringify({ '*': 'All' }))
    } catch {
      // No storage: the tests that need the whole page will say so.
    }
  })
})

// The League page's table of every team.
const leagueTable = (page: Page) => page.locator('section').filter({ has: page.getByRole('heading', { name: 'How the teams compare' }) }).locator('table')

test.describe('without a ROM', () => {
  test('shows the welcome screen and the help', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { name: 'NOSE4Web' })).toBeVisible()
    await expect(page.getByText('It is never uploaded')).toBeVisible()

    await page.getByRole('button', { name: 'How to use it' }).click()
    await expect(page.getByRole('heading', { name: 'Getting started' })).toBeVisible()
    await page.getByRole('link', { name: 'Spreadsheet files' }).click()
    await expect(page.getByRole('heading', { name: 'Spreadsheet files' })).toBeInViewport()

    await page.getByRole('button', { name: 'Back' }).click()
    // The walkthroughs, before a ROM is open too.
    await page.getByRole('button', { name: 'Walkthroughs' }).click()
    await page.getByRole('link', { name: 'A bigger job: a ROM of a real NHL season (1987-88)' }).click()
    await expect(page.getByRole('heading', { name: 'A bigger job: a ROM of a real NHL season (1987-88)' })).toBeInViewport()
    // The ratings method, with its weights from the code.
    await page.getByRole('link', { name: 'How Real NHL season rates players' }).click()
    await expect(page.getByRole('heading', { name: 'How Real NHL season rates players' })).toBeInViewport()
    await page.locator('summary', { hasText: 'All the weights' }).click()
    await expect(page.getByRole('cell', { name: 'Shot Accuracy' }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    // The FAQ, a page of its own.
    await page.getByRole('button', { name: 'FAQ' }).click()
    await expect(page.getByRole('heading', { name: 'FAQ' })).toBeVisible()
    await expect(page.getByText('What is the difference between the ROM, a project file and a patch?')).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(page.getByRole('button', { name: 'How to use it' })).toBeVisible()
    // The features list, before a ROM is open too, with each game's hacks folded away.
    await page.getByRole('button', { name: 'Features list' }).click()
    await expect(page.getByRole('heading', { name: 'Features list' })).toBeVisible()
    for (const game of ['NHL 94 \\(Genesis\\)', "NHL '94 \\(SNES\\)", "NHL '95 \\(Genesis\\)"])
      await expect(page.getByText(new RegExp(`^${game}: \\d+ hacks$`))).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Fixes' }).first()).toBeHidden()
    await page.getByText(/^NHL 94 \(Genesis\): \d+ hacks$/).click()
    await expect(page.getByRole('heading', { name: 'Fixes' }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
  })

  test('explains when a file is not a ROM', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles({ name: 'notes.bin', mimeType: 'application/octet-stream', buffer: Buffer.from('hello') })
    await expect(page.getByText('This file is not a Sega Genesis ROM or NHL 94 for the SNES.')).toBeVisible()
  })
})

test.describe('with the NHL 94 ROM', () => {
  test.skip(!hasRom, 'needs ../nhl94.bin')

  test('shows a page one section at a time, by the tabs at its top', async ({ page }) => {
    // Nothing chosen yet, as for someone new (once: the reload below keeps what was chosen).
    await page.addInitScript(() => {
      if (sessionStorage.getItem('tabs-test') !== null) return
      sessionStorage.setItem('tabs-test', '1')
      localStorage.setItem('nose4web.sectionTabs', '{}')
    })
    await openRom(page)
    const tabs = page.locator('.section-tabs')
    const tab = (name: string) => tabs.getByRole('tab', { name, exact: true })
    const section = (name: string) => page.locator('main > section').filter({ has: page.getByRole('heading', { name, exact: true }) })
    // A team opens on its names, counts and ratings; the roster, its tools and tables, is a tab of its own.
    await expect(tab('Team')).toHaveAttribute('aria-selected', 'true')
    await expect(section('Team')).toBeVisible()
    await expect(section('Skaters')).toBeHidden()
    await expect(page.getByRole('combobox', { name: 'Show attributes as' })).toBeHidden()
    // A tab shows its sections whole: their headings do not fold.
    await expect(section('Team').locator('h2')).not.toHaveAttribute('aria-expanded')
    await tab('Roster').click()
    await expect(section('Team')).toBeHidden()
    for (const name of ['Goalies', 'Skaters']) await expect(section(name)).toBeVisible()
    await expect(page.getByRole('combobox', { name: 'Show attributes as' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Add defenceman' })).toBeVisible()
    await expect(section('Lines')).toBeHidden()
    await tab('Lines').click()
    await expect(section('Lines')).toBeVisible()
    await expect(section('Skaters')).toBeHidden()
    // The roster's tools, between its sections and Lines, go with the roster.
    await expect(page.getByRole('combobox', { name: 'Show attributes as' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Add defenceman' })).toBeHidden()
    // Only the lines' Copy selected is left (a hidden button is not one on the page).
    await expect(page.getByRole('button', { name: 'Copy selected' })).toHaveCount(1)
    // The teams share their tab.
    await team(page, 'Boston Bruins').click()
    await expect(tab('Lines')).toHaveAttribute('aria-selected', 'true')
    await expect(section('Lines')).toBeVisible()
    // The arrow keys go from tab to tab, Home and End to the first and last.
    await tab('Lines').focus()
    await page.keyboard.press('ArrowRight')
    await expect(tab('Colours')).toHaveAttribute('aria-selected', 'true')
    await expect(tab('Colours')).toBeFocused()
    await page.keyboard.press('Home')
    await expect(tab('Team')).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(tab('All')).toHaveAttribute('aria-selected', 'true')
    await tab('Colours').click()
    for (const name of ['Home colours', 'Away colours']) await expect(section(name)).toBeVisible()
    // Every section, one under another.
    await tab('All').click()
    for (const name of ['Team', 'Skaters', 'Lines', 'Home colours']) await expect(section(name)).toBeVisible()
    // There, as one long page, each folds.
    await expect(section('Lines').locator('h2')).toHaveAttribute('aria-expanded', 'true')
    // Each other page has its own, the first to start; the Hacks page's Apply under every tab.
    await entry(page, 'Game settings').click()
    await expect(tab('Menu and clock')).toHaveAttribute('aria-selected', 'true')
    await expect(section('Clock')).toBeVisible()
    await expect(section('Playoff draws')).toBeHidden()
    // Its sections in groups.
    await expect(tabs.getByRole('tab')).toHaveText(['Menu and clock', 'Playoff draws', 'Screen text', 'Pictures', 'All'])
    await tab('Screen text').click()
    for (const name of ["Ron Barr's matchup screen text", 'Title screen credits', 'Rule messages']) await expect(section(name)).toBeVisible()
    await expect(section('Clock')).toBeHidden()
    await entry(page, 'Hacks').click()
    await expect(tab('Fixes')).toHaveAttribute('aria-selected', 'true')
    await tab('Rules').click()
    await expect(page.locator('#hacks-rules')).toBeVisible()
    await expect(page.locator('#hacks-fixes')).toBeHidden()
    await expect(page.locator('#hacks-apply')).toBeVisible()
    // Help is read through, and has none; its contents still go to each part.
    await entry(page, 'Help').click()
    await expect(tabs).toHaveCount(0)
    // Remembered in this browser.
    await page.reload()
    await romPicker(page).setInputFiles(romPath)
    await expect(tab('All')).toHaveAttribute('aria-selected', 'true')
  })

  test('opens the ROM and shows a team', async ({ page }) => {
    await openRom(page)
    await expect(page.locator('header')).toContainText('NHL 94')
    await expect(page.locator('header')).toContainText(bytesFree(0))
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('Guy Hebert')
    await expect(rows(page, 'Skaters')).toHaveCount(16)
    await expect(page.locator('p.notice')).toHaveCount(0) // only for hacks with fewer skaters
    await team(page, 'Montreal Canadiens').click()
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('Patrick Roy')
    // The teams are one list; the arrows beside it go to the team before and after, round from the last to the first.
    await page.getByRole('button', { name: 'Next team' }).click()
    await expect(teamList(page).locator('option:checked')).toHaveText('New Jersey Devils')
    await page.getByRole('button', { name: 'Previous team' }).click()
    await expect(teamList(page).locator('option:checked')).toHaveText('Montreal Canadiens')
    await team(page, 'Anaheim Mighty Ducks').click()
    await page.getByRole('button', { name: 'Previous team' }).click()
    await expect(teamList(page)).toHaveValue('27')
    // Teams in the nav goes back to the team last shown.
    await entry(page, 'League').click()
    await expect(teamList(page)).toBeHidden()
    await page.locator('nav').getByRole('button', { name: 'Teams', exact: true }).click()
    await expect(teamList(page)).toHaveValue('27')
    await shoot(page, { path: 'test-results/shots/team.png', fullPage: true })
  })

  test('searches pages, hacks, players and Help, and goes to what is found', async ({ page }) => {
    await openRom(page)
    const box = page.getByLabel('Search pages, hacks, players and help')
    const results = page.locator('.search-results button')
    const shown = page.locator('main .place-shown')

    await box.fill('4 on 4 overtime')
    await expect(results.first()).toContainText('3 on 3 or 4 on 4 overtime')
    await box.press('Enter')
    await expect(shown).toHaveAttribute('id', 'hack-threeOnThree')
    await expect(shown).toBeVisible()

    await box.fill('gretzky')
    await results.filter({ hasText: 'Los Angeles Kings' }).click()
    await expect(teamList(page).locator('option:checked')).toHaveText('Los Angeles Kings')
    await expect(shown.locator('input.name')).toHaveValue('Wayne Gretzky')

    await box.fill('0 bytes free')
    await results.filter({ hasText: 'Is something wrong with my ROM?' }).first().click()
    await expect(page.locator('main h2').first()).toContainText('FAQ')
    await expect(shown).toBeInViewport()

    await box.fill('zamboni')
    await expect(page.locator('.search-results')).toBeVisible()
    await expect(results).toHaveCount(0)
    await box.press('Escape')
    await expect(page.locator('.search-results')).toBeHidden()
  })

  test("finds a player on another team from a team's roster", async ({ page }) => {
    await openRom(page)
    await page.getByLabel('Find', { exact: true }).fill('patrick roy')
    await expect(page.getByText('None here with “patrick roy” in their name.')).toHaveCount(2)
    await page.getByRole('button', { name: 'Patrick Roy, Montreal Canadiens' }).click()
    await expect(teamList(page).locator('option:checked')).toHaveText('Montreal Canadiens')
    await expect(page.locator('main .place-shown input.name')).toHaveValue('Patrick Roy')
  })

  test('says which pictures show the old team after a new name, and letters the banners', async ({ page }) => {
    await openRom(page)
    const note = page.locator('p.notice').filter({ hasText: 'still show' })
    await expect(note).toHaveCount(0)
    await page.getByLabel('Location', { exact: true }).fill('Quebec')
    await expect(note).toContainText("This team's banners and logos are pictures, so they still show Anaheim.")
    await note.getByRole('button', { name: 'Put Quebec on the banners' }).click()
    await expect(note).toContainText('The banners now say QUEBEC.')
    await expect(note).toContainText("This team's logos are pictures")
    await note.getByRole('button', { name: 'Go to the logos' }).click()
    await expect(page.locator('main .place-shown')).toHaveText('Logos and banners')
    // The name put back: nothing to say about the logos.
    await page.getByLabel('Location', { exact: true }).fill('Anaheim')
    await expect(note).toHaveCount(0)
  })

  test("goes between overtime's length and what happens in a tie", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Game settings').click()
    await page.getByRole('button', { name: 'Choose what happens in a tie' }).click()
    await expect(page.locator('main .place-shown')).toHaveAttribute('id', 'hack-seasonTies')
    await page.getByRole('button', { name: "Set overtime's length" }).click()
    await expect(page.locator('main .place-shown')).toHaveText('Clock')
  })

  test('makes up attributes for selected players, by archetype and level or at random', async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    const skater = rows(page, 'Skaters').last()
    const goalie = rows(page, 'Goalies').first()
    const overall = (row: Locator) => row.locator('td').nth(5)
    const [name, before] = [await nameOf(skater).inputValue(), await overall(skater).textContent()]
    // With only skaters selected, only the kinds of skater are offered.
    await tick(skater)
    await expect(main.getByLabel('Kind of goalie')).toBeHidden()
    await main.getByLabel('Kind of skater').selectOption({ label: 'Sniper' })
    await main.getByLabel('Level of player').selectOption({ label: 'Superstar' })
    await main.getByRole('button', { name: 'Make', exact: true }).click()
    await expect(main.getByText(`${name}: new attributes. Undo puts the old ones back.`)).toBeVisible()
    expect(Number(await overall(skater).textContent())).toBeGreaterThan(85)
    await expect(nameOf(skater)).toHaveValue(name)
    // A goalie selected too: goalies and skaters cannot be made up together.
    await tick(goalie)
    await expect(main.getByText('To make up attributes, select only goalies or only skaters.')).toBeVisible()
    await expect(main.getByRole('button', { name: 'Random', exact: true })).toHaveCount(0)
    // The goalie alone: only the kinds of goalie are offered.
    await skater.locator('input[type=checkbox]').uncheck()
    await expect(main.getByLabel('Kind of skater')).toBeHidden()
    await expect(main.getByLabel('Kind of goalie')).toBeVisible()
    await main.getByLabel('Level of player').selectOption({ label: 'Weak' })
    await main.getByRole('button', { name: 'Random', exact: true }).click()
    await expect(main.getByText('Guy Hebert: new attributes, at random. Undo puts the old ones back.')).toBeVisible()
    expect(Number(await overall(goalie).textContent())).toBeLessThan(70)
    // With random names, a made-up first and last name, not the old one.
    // A level of Random is on the list too, for a player wholly at random.
    await goalie.locator('input[type=checkbox]').uncheck()
    await tick(skater)
    await main.getByLabel('Level of player').selectOption({ label: 'Random' })
    await main.getByLabel('with random names').check()
    await main.getByRole('button', { name: 'Make', exact: true }).click()
    await expect(main.getByText(/^[A-Z][a-z]+ [A-Z][A-Za-z]+: new names and attributes\. Undo puts the old ones back\.$/)).toBeVisible()
    await expect(nameOf(skater)).not.toHaveValue(name)
    await expect(nameOf(skater)).toHaveValue(/^[A-Z][a-z]+ [A-Z][A-Za-z]+$/)
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Undo' }).click()
    await expect(nameOf(skater)).toHaveValue(name)
    await expect(overall(skater)).toHaveText(before!)
  })

  test('shows the bar for selected players with the Skaters folded', async ({ page }) => {
    await openRom(page)
    const skaters = page.getByRole('heading', { name: 'Skaters', exact: true })
    await skaters.click()
    await expect(skaters).toHaveAttribute('aria-expanded', 'false')
    await tick(rows(page, 'Goalies').first())
    await expect(page.locator('.ticked-tools')).toBeVisible()
    await expect(page.locator('.ticked-tools')).toContainText('Guy Hebert selected.')
    await skaters.click()
  })

  test('folds a section by its heading, and keeps it folded on another team', async ({ page }) => {
    await openRom(page)
    const heading = page.getByRole('heading', { name: 'Goalies', exact: true })
    await expect(heading).toHaveAttribute('aria-expanded', 'true')
    await heading.click()
    await expect(heading).toHaveAttribute('aria-expanded', 'false')
    await expect(rows(page, 'Goalies').first()).toBeHidden()
    await team(page, 'Montreal Canadiens').click()
    await expect(rows(page, 'Goalies').first()).toBeHidden()
    await heading.focus()
    await page.keyboard.press('Enter')
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('Patrick Roy')
  })

  test('tracks unsaved edits, blocks an oversized ROM, and undoes', async ({ page }) => {
    await openRom(page)
    const goalie = nameOf(rows(page, 'Goalies').first())
    const downloadRom = page.getByRole('button', { name: 'Download ROM' })
    await expect(page.getByText('Not downloaded yet')).toBeHidden()

    await goalie.fill('Guy Hebert The Second')
    await expect(page.getByText('Not downloaded yet')).toBeVisible()
    await expect(page.locator('header')).toContainText('bytes over the limit')
    await expect(downloadRom).toBeDisabled()

    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(goalie).toHaveValue('Guy Hebert')
    await expect(page.locator('header')).toContainText(bytesFree(0))
    await expect(page.getByText('Not downloaded yet')).toBeHidden()

    await page.getByRole('button', { name: 'Redo' }).click()
    await expect(goalie).toHaveValue('Guy Hebert The Second')
  })

  test('adds roster space, downloads a ROM, and reopens it with the edits', async ({ page }) => {
    await openRom(page)
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    await expect(page.locator('header')).toContainText('934 bytes free')
    await nameOf(rows(page, 'Skaters').first()).fill('A Considerably Longer Name')
    await page.getByRole('button', { name: 'Add defenceman' }).click()
    await expect(rows(page, 'Skaters')).toHaveCount(17)
    await expect(nameOf(rows(page, 'Skaters').last())).toHaveValue('# 19')
    // A forward goes after the last forward, as one, with the defencemen after them.
    await page.getByRole('button', { name: 'Add forward' }).click()
    await expect(rows(page, 'Skaters')).toHaveCount(18)
    // Anaheim's ninth forward is the 11th player, so the new one is the 12th, the tenth skater.
    await expect(nameOf(rows(page, 'Skaters').nth(9))).toHaveValue('# 12')

    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    // Not under the opened file's name, and a note says what it is called and what to do with it.
    expect(download.suggestedFilename()).toBe('nhl94_edited.bin')
    await expect(page.locator('input.rom-name')).toHaveValue('nhl94_edited')
    const note = page.locator('.downloaded')
    await expect(note).toContainText('Saved as nhl94_edited.bin')
    await expect(note).toContainText('_edited was added')
    const saved = readFileSync(await download.path())
    expect(saved.length).toBe(1048576)
    await expect(page.getByText('Not downloaded yet')).toBeHidden()
    await note.getByRole('button', { name: 'Give it to your league' }).click()
    await expect(page.locator('#guide-give')).toBeInViewport()
    // The same name again, now that it is its own.
    expect((await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).suggestedFilename()).toBe('nhl94_edited.bin')
    await expect(note).not.toContainText('_edited was added')
    await note.getByRole('button', { name: 'Close' }).click()
    await expect(note).toHaveCount(0)

    await romPicker(page).setInputFiles({ name: 'edited.bin', mimeType: 'application/octet-stream', buffer: saved })
    await expect(page.locator('input.rom-name')).toHaveValue('edited')
    await expect(nameOf(rows(page, 'Skaters').first())).toHaveValue('A Considerably Longer Name')
    await expect(rows(page, 'Skaters')).toHaveCount(18)
    await expect(nameOf(rows(page, 'Skaters').nth(9))).toHaveValue('# 12')
    // The second expansion is now on offer, and warns that the ROM grows.
    await expect(page.getByRole('button', { name: /Add 512 bytes of roster space \(ROM grows to 2 MB\)/ })).toBeVisible()
  })

  test('downloads a patch', async ({ page }) => {
    await openRom(page)
    await rows(page, 'Skaters').first().locator('input.num').first().fill('77')
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download patch' }))
    expect(download.suggestedFilename()).toBe('nhl94.ips')
    const patch = readFileSync(await download.path())
    expect(patch.subarray(0, 5).toString()).toBe('PATCH')
    expect(patch.subarray(-3).toString()).toBe('EOF')
    // Put on the original game, the patch gives the same bytes as the downloaded ROM.
    const rom = readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())
    let patched = Buffer.from(readFileSync(romPath))
    let at = 5
    // Each record: where (3 bytes), how many (2), then the bytes, or for 0 a run: its length (2) and its byte.
    while (patch.subarray(at, at + 3).toString() !== 'EOF') {
      const offset = patch.readUIntBE(at, 3)
      const size = patch.readUInt16BE(at + 3)
      at += 5
      const bytes = size ? patch.subarray(at, at + size) : Buffer.alloc(patch.readUInt16BE(at), patch[at + 2])
      at += size ? size : 3
      if (offset + bytes.length > patched.length) patched = Buffer.concat([patched, Buffer.alloc(offset + bytes.length - patched.length)])
      bytes.copy(patched, offset)
    }
    expect(at).toBe(patch.length - 3)
    expect(patched.length).toBe(rom.length)
    expect(patched.equals(rom)).toBe(true)
  })

  test('draws the colour previews and redraws them when a colour changes', async ({ page }) => {
    await openRom(page)
    const preview = page.locator('canvas.preview').first()
    await expect(preview).toBeVisible()
    const colours = () =>
      preview.evaluate((canvas: HTMLCanvasElement) => {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
        const seen = new Set<string>()
        for (let i = 0; i < data.length; i += 4) seen.add(`${data[i]},${data[i + 1]},${data[i + 2]},${data[i + 3]}`)
        return [...seen].sort()
      })
    const before = await colours()
    expect(before.length).toBeGreaterThan(5) // a real picture, not a blank box

    // The first swatch is the jersey and helmet's lightest colour. Make it pure red.
    const home = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Home colours' }) })
    const sliders = home.locator('input[type=range]')
    await sliders.nth(0).fill('7')
    await sliders.nth(1).fill('0')
    await sliders.nth(2).fill('0')
    // The preview redraws after the change, so wait for it.
    await expect.poll(colours).toContain('255,0,0,255')
    expect(await colours()).not.toEqual(before)
    await shoot(home, { path: 'test-results/shots/colours.png' })

    await entry(page, 'Rink colours').click()
    // The rink colours' preview (the side-on scoreboard's picture is a preview too, further down).
    await expect(page.locator('canvas.preview').first()).toBeVisible()
    await shoot(page, { path: 'test-results/shots/rink.png', fullPage: true })
  })

  test("gives a home team its own pre-game song, and puts the game's own back", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Music').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Pre-game songs' }) })
    const boston = section.getByLabel('Pre-game song: Boston Bruins')
    await expect(boston).toHaveValue(String(0x7a))
    await boston.selectOption({ label: 'Title music' })
    await expect(boston).toHaveValue(String(0x78))
    await section.getByLabel('Pre-game song: Buffalo Sabres').selectOption({ label: 'Silence' })
    await expect(section.getByLabel('Pre-game song: Buffalo Sabres')).toHaveValue(String(0xffff))
    await section.getByRole('button', { name: "Every team the game's own music" }).click()
    await expect(boston).toHaveValue(String(0x7a))
    await expect(section.getByRole('button', { name: "Every team the game's own music" })).toHaveCount(0)
  })

  test('gives the teams ticked generic player pictures, and Undo puts the photos back', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Bulk changes').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Generic player pictures' }) })
    const button = section.getByRole('button', { name: /^Use the generic picture for/ })
    await expect(button).toBeDisabled()
    // Anaheim has only generic pictures; Boston has its own.
    await expect(section.getByText(/Anaheim.*\(generic already\)/)).toBeVisible()
    await section.getByRole('checkbox', { name: 'Boston Bruins' }).check()
    await expect(button).toBeEnabled()
    await button.click()
    await expect(section).toContainText('changed to the generic picture. Undo puts them back.')
    await expect(section.getByText('Boston Bruins (generic already)')).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).first().click()
    await expect(section.getByText('Boston Bruins (generic already)')).toHaveCount(0)
  })

  test('makes a schedule for the teams in the menu and saves it as a spreadsheet', async ({ page }) => {
    await openRom(page)
    await entry(page, 'League').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Schedule maker' }) })
    // The original game's 26 teams (not the All-Stars), each pair meeting 4 times: 100 games each.
    await expect(section.getByRole('status')).toContainText('1300 games')
    await expect(section.getByRole('status')).toContainText('Every team plays 100.')
    // Two groups: Boston and Buffalo meet 6 times, the rest 2.
    await section.getByLabel('Boston Bruins\'s group').fill('A')
    await section.getByLabel('Buffalo Sabres\'s group').fill('A')
    await section.getByLabel('Times two teams of one group meet').fill('6')
    await section.getByLabel('Times two teams of different groups meet').fill('2')
    await expect(section.getByRole('status')).toContainText('654 games')
    const csv = await downloadFrom(page, section.getByRole('button', { name: 'Save as a spreadsheet' }))
    expect(csv.suggestedFilename()).toBe('schedule.csv')
    const text = readFileSync(await csv.path(), 'utf8')
    expect(text.replace(/^﻿/, '').split(/\r?\n/)[0]).toBe('Game,Day,Home,Visitors')
  })

  test("gives a home team its own boards trim and red markings, and the rink's own back", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: "Each home team's rink colours" }) })
    const row = section.locator('tr').filter({ hasText: 'Boston Bruins' })
    const own = row.getByRole('button', { name: "The rink's own" })
    await expect(own).toHaveCount(0)
    const trim = section.getByLabel('Boards trim: Boston Bruins')
    await trim.fill('#000000')
    await expect(trim).toHaveValue('#000000')
    await expect(own).toHaveCount(1)
    const markings = section.getByLabel('Red markings: Boston Bruins')
    const red = await markings.inputValue()
    await markings.fill('#0000ff')
    await expect(markings).toHaveValue('#0000ff')
    await expect(own).toHaveCount(2)
    await own.first().click()
    await expect(own).toHaveCount(1)
    await expect(markings).toHaveValue('#0000ff')
    await own.click()
    await expect(own).toHaveCount(0)
    await expect(markings).toHaveValue(red)
  })

  test('draws the whole rink, with two teams on the benches, and exports it as a PNG', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'The whole rink' }) })
    await expect(section.getByText(/384 by 904 pixels/)).toBeVisible()
    const rink = section.getByLabel('The whole rink')
    await expect(rink).toHaveAttribute('width', '384')
    await section.getByLabel('Home').selectOption({ label: 'Montreal Canadiens' })
    const png = await downloadFrom(page, section.getByRole('button', { name: 'Export as PNG' }))
    expect(png.suggestedFilename()).toBe('rink.png')
    const guide = await downloadFrom(page, section.getByRole('button', { name: 'Drawing guide' }))
    expect(guide.suggestedFilename()).toBe('rink_guide.png')
    // Its own picture back in: the rink looks the same (its squares may be stored in another order).
    const drawn = () => section.getByLabel('The whole rink', { exact: true }).evaluate((c: HTMLCanvasElement) => c.toDataURL())
    const before = await drawn()
    await section.getByLabel('Import a rink picture').setInputFiles(await png.path())
    await expect(section.getByText(/^The rink is now the picture: it takes \d+ of the \d+ squares/)).toBeVisible()
    await expect.poll(drawn).toBe(before)
    // The reverse angle replay's rink, exported under its own name.
    await section.getByLabel('Which rink').selectOption('reverse')
    const reverse = await downloadFrom(page, section.getByRole('button', { name: 'Export as PNG' }))
    expect(reverse.suggestedFilename()).toBe('rink_reverse.png')
  })

  test("brings the benches back from another ROM, and chooses their floor's colour", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'The whole rink' }) })
    const drawn = () => section.getByLabel('The whole rink', { exact: true }).evaluate((c: HTMLCanvasElement) => c.toDataURL())
    const original = await drawn()
    // A bench painted over (squares 4 and 5 across, 30 to 41 down), then back from the original game's ROM.
    await section.getByRole('button', { name: 'Edit the rink…' }).click()
    const editor = section.getByRole('group', { name: 'Draw the rink' })
    await editor.getByLabel('Zoom').selectOption('2')
    await editor.getByRole('button', { name: 'Row 0 colour 3', exact: true }).click()
    await editor.getByRole('button', { name: 'Filled rectangle' }).click()
    const canvas = editor.getByLabel('Rink, drawn large')
    await canvas.evaluate((c: HTMLCanvasElement) => c.scrollIntoView({ block: 'start' }))
    const box = (await canvas.boundingBox())!
    const at = (x: number, y: number) => [box.x + ((x + 0.5) * box.width) / 384, box.y + ((y + 0.5) * box.height) / 680] as const
    await page.mouse.move(...at(32, 240))
    await page.mouse.down()
    await page.mouse.move(...at(47, 335), { steps: 4 })
    await page.mouse.up()
    await editor.getByRole('button', { name: 'Done drawing' }).click()
    await expect.poll(drawn).not.toBe(original)
    await section.getByLabel('Copy the benches from another ROM').setInputFiles(romPath)
    await expect(section.getByText(/^Both benches, on the rink and the reverse angle replay's, are as nhl94\.bin has them/)).toBeVisible()
    await expect.poll(drawn).toBe(original)
    // The penalty boxes too, when ticked.
    await section.getByLabel('and the penalty boxes', { exact: true }).check()
    await section.getByLabel('Copy the benches from another ROM').setInputFiles(romPath)
    await expect(section.getByText(/^Both benches and both penalty boxes, on the rink and the reverse angle replay's, are as nhl94\.bin has them/)).toBeVisible()
    // Keep this ROM's benches and penalty boxes is ticked to begin with.
    await expect(section.getByLabel("Keep this ROM's benches and penalty boxes")).toBeChecked()
    // The benches' floor in a rink colour, and back to the game's own.
    await section.getByLabel("The benches' floor colour").selectOption('5')
    await expect(section.getByText(/^The benches' floor is rink colour 5 \(\$AAA\)/)).toBeVisible()
    await section.getByLabel("The benches' floor colour").selectOption('')
    await expect(section.getByText(/^The benches' floor is see-through again/)).toBeVisible()
    // The shadows can still be chosen.
    await expect(section.getByLabel("The bench players' shadows colour")).toBeVisible()
  })

  test('edits the rink here: a stroke goes in and is stamped again further along, and one over the room is refused', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'The whole rink' }) })
    await section.getByRole('button', { name: 'Edit the rink…' }).click()
    const editor = section.getByRole('group', { name: 'Draw the rink' })
    await editor.getByLabel('Zoom').selectOption('2')
    const canvas = editor.getByLabel('Rink, drawn large')
    await canvas.evaluate((c: HTMLCanvasElement) => c.scrollIntoView({ block: 'start' }))
    const drag = async (from: [number, number], to: [number, number]) => {
      const box = (await canvas.boundingBox())!
      const at = (x: number, y: number) => [box.x + ((x + 0.5) * box.width) / 384, box.y + ((y + 0.5) * box.height) / 680] as const
      await page.mouse.move(...at(...from))
      await page.mouse.down()
      await page.mouse.move(...at(...to), { steps: 4 })
      await page.mouse.up()
    }
    await expect(editor.getByText(/^It takes \d+ of the \d+ squares/)).toBeVisible()
    // A block of one colour on the top boards: one square, repeated.
    await editor.getByRole('button', { name: 'Row 0 colour 12', exact: true }).click()
    await editor.getByRole('button', { name: 'Filled rectangle' }).click()
    await drag([128, 40], [143, 47])
    await expect(section.getByRole('button', { name: 'Put back the original rink' })).toBeVisible()
    // Copied and stamped further along: no more squares (fewer, where it covers one used only there).
    const before = await editor.getByText(/^It takes \d+ of the/).textContent()
    await editor.getByRole('button', { name: 'Copy' }).click()
    await drag([128, 40], [143, 47])
    await editor.getByRole('button', { name: 'Stamp' }).click()
    await drag([200, 40], [200, 40])
    const count = (text: string | null) => Number(/It takes (\d+)/.exec(text ?? '')![1])
    await expect.poll(async () => count(await editor.getByText(/^It takes \d+ of the/).textContent())).toBeLessThanOrEqual(count(before))
    // Noise over a big area needs far more squares than room can be made for by merging a few: refused, the rink as
    // it was.
    await editor.getByRole('button', { name: 'Row 0 colour 3', exact: true }).click()
    await editor.getByRole('button', { name: 'Pencil' }).click()
    const box = (await canvas.boundingBox())!
    await page.mouse.move(box.x + 40, box.y + 120)
    await page.mouse.down()
    for (let i = 0; i < 30; i++) await page.mouse.move(box.x + 40 + ((i * 37) % 680), box.y + 120 + ((i * 53) % 380))
    await page.mouse.up()
    await expect(editor.getByText(/Edit rejected: This stroke needs \d+ more different squares/)).toBeVisible()
    await editor.getByRole('button', { name: 'Done drawing' }).click()
    await expect(editor).toHaveCount(0)
  })

  test('previews Make it fit for a picture over the room: a click keeps a square, or I choose the squares, then Put it in', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'The whole rink' }) })
    // The rink exported, with noise over a block of 16 by 20 squares: far more new squares than there is room for.
    const png = readFileSync(await (await downloadFrom(page, section.getByRole('button', { name: 'Export as PNG' }))).path())
    const noisy = await page.evaluate(async (b64) => {
      const image = new Image()
      image.src = `data:image/png;base64,${b64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.width
      canvas.height = image.height
      const context = canvas.getContext('2d')!
      context.drawImage(image, 0, 0)
      const block = context.getImageData(96, 96, 128, 160)
      let seed = 7
      for (let i = 0; i < block.data.length; i += 4) {
        seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
        block.data.set([seed >>> 24, (seed >>> 16) & 255, (seed >>> 8) & 255, 255], i)
      }
      context.putImageData(block, 96, 96)
      return canvas.toDataURL('image/png')
    }, png.toString('base64'))
    await section.getByLabel('Import a rink picture').setInputFiles({ name: 'noisy.png', mimeType: 'image/png', buffer: Buffer.from(noisy.split(',')[1], 'base64') })
    await expect(section.getByText('The picture is not in yet')).toBeVisible()
    const proposal = section.getByText(/^To fit, \d+ squares would be swapped for the closest ones the rink has \(\d+ pixels differ\), outlined in yellow/)
    await expect(proposal).toBeVisible()
    const preview = section.getByLabel('Make it fit preview')
    // The first square (16 by 16 on the canvas, drawn twice as large) outlined in a colour: its four corners in it.
    const outlined = (colour: [number, number, number]) =>
      preview.evaluate((c: HTMLCanvasElement, [r, g, b]) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
        const is = (x: number, y: number) => {
          const i = (y * c.width + x) * 4
          return data[i] === r && data[i + 1] === g && data[i + 2] === b
        }
        for (let y = 0; y < c.height; y += 16) for (let x = 0; x < c.width; x += 16) if (is(x + 1, y + 1) && is(x + 14, y + 1) && is(x + 1, y + 14) && is(x + 14, y + 14)) return { x, y }
        return null
      }, colour)
    // A click on the canvas at (x, y) of its own pixels (the bar pinned at the top can cover the square in view).
    const clickAt = (x: number, y: number) =>
      preview.evaluate((c: HTMLCanvasElement, [px, py]) => {
        const r = c.getBoundingClientRect()
        c.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + (px * r.width) / c.width, clientY: r.top + (py * r.height) / c.height }))
      }, [x, y])
    const swap = await outlined([255, 220, 0])
    expect(swap).not.toBeNull()
    // Clicked, it is kept exact (green), and another is swapped in its place.
    await clickAt(swap!.x + 8, swap!.y + 8)
    await expect(section.getByText(/1 square kept, outlined in green/)).toBeVisible()
    await expect.poll(() => outlined([40, 220, 90])).toEqual(swap)
    // I'll choose the squares: none chosen, so it says how many more; two noise squares chosen make it two fewer.
    await section.getByLabel("I'll choose the squares").check()
    const more = async () => Number(/Choose (\d+) more squares? that may be merged/.exec((await section.getByText(/Choose \d+ more squares? that may be merged/).textContent()) ?? '')![1])
    await expect(section.getByText(/Choose \d+ more squares? that may be merged/)).toBeVisible()
    await expect(section.getByRole('button', { name: 'Put it in' })).toBeDisabled()
    const before = await more()
    await clickAt(96 * 2 + 8, 96 * 2 + 8)
    await clickAt(112 * 2 + 8, 96 * 2 + 8)
    await expect.poll(more).toBe(before - 2)
    // Back to Pick for me, the kept square still kept: Put it in, and the rink changes, the swaps outlined.
    await section.getByLabel('Pick for me').check()
    await expect(proposal).toBeVisible()
    await section.getByRole('button', { name: 'Put it in' }).click()
    await expect(section.getByText(/^The rink is now the picture: .* To fit, \d+ squares were swapped/)).toBeVisible()
    await expect(section.getByText('The picture is not in yet')).toHaveCount(0)
    await expect(section.getByText(/squares? changed to make room, outlined in yellow/)).toBeVisible()
    await expect(section.getByRole('button', { name: 'Put back the original rink' })).toBeVisible()
  })

  test('outlines the squares a stroke merged to make room, and Undo takes the outlines away with it', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'The whole rink' }) })
    await section.getByRole('button', { name: 'Edit the rink…' }).click()
    const editor = section.getByRole('group', { name: 'Draw the rink' })
    await editor.getByLabel('Zoom').selectOption('2')
    await editor.getByRole('button', { name: 'Row 0 colour 4', exact: true }).click()
    await editor.getByRole('button', { name: 'Line', exact: true }).click()
    const canvas = editor.getByLabel('Rink, drawn large')
    await canvas.evaluate((c: HTMLCanvasElement) => c.scrollIntoView({ block: 'start' }))
    const box = (await canvas.boundingBox())!
    const at = (x: number, y: number) => [box.x + ((x + 0.5) * box.width) / 384, box.y + ((y + 0.5) * box.height) / 680] as const
    // Shallow lines across the ice: each 8 by 8 square they cross a new one, more than the rink has room for.
    const outlined = section.getByText(/squares? changed to make room, outlined in yellow/)
    for (let k = 0; k < 6 && !(await outlined.isVisible()); k++) {
      await page.mouse.move(...at(4, 120 + k * 24))
      await page.mouse.down()
      await page.mouse.move(...at(200, 131 + k * 24), { steps: 4 })
      await page.mouse.up()
    }
    await expect(outlined).toBeVisible()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(outlined).toHaveCount(0)
  })

  test('edits the side-on scoreboard here: a stroke goes in, and the original goes back', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Side-on scoreboard' }) })
    await section.getByRole('button', { name: 'Edit the side-on scoreboard…' }).click()
    const editor = section.getByRole('group', { name: 'Draw the side-on scoreboard' })
    await expect(editor.getByText(/^It takes \d+ of the 454 squares/)).toBeVisible()
    await editor.getByLabel('Zoom').selectOption('2')
    const canvas = editor.getByLabel('Side-on scoreboard, drawn large')
    await editor.getByRole('button', { name: 'Row 0 colour 12', exact: true }).click()
    await editor.getByRole('button', { name: 'Filled rectangle' }).click()
    await canvas.evaluate((c: HTMLCanvasElement) => c.scrollIntoView({ block: 'start' }))
    const box = (await canvas.boundingBox())!
    const at = (x: number, y: number) => [box.x + ((x + 0.5) * box.width) / 256, box.y + ((y + 0.5) * box.height) / 224] as const
    await page.mouse.move(...at(64, 144))
    await page.mouse.down()
    await page.mouse.move(...at(95, 159), { steps: 4 })
    await page.mouse.up()
    await expect(section.getByText('A picture of your own.')).toBeVisible()
    await section.getByRole('button', { name: 'Put back the original' }).click()
    await expect(section.getByText("The original game's picture.")).toBeVisible()
  })

  test('shows the fans over the rink, hides one by hand, a theme hides those over the stands, and the original rink goes back', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'The whole rink' }) })
    await section.getByRole('button', { name: 'Show the fans' }).click()
    // 102 of the crowd and 61 of the stands' arena animations.
    await expect(section.getByText(/^163 fans, 0 hidden/)).toBeVisible()
    const canvas = section.getByLabel('The whole rink, with its fans')
    // Its top edge clear of the section tabs, which stay at the top of the page and would take the clicks.
    await canvas.evaluate((c: HTMLCanvasElement) => {
      c.style.scrollMarginTop = '150px'
      c.scrollIntoView({ block: 'start' })
    })
    // The first fan's box: x 8 to 31, y 0 to 22 of the rink.
    const box = (await canvas.boundingBox())!
    await page.mouse.click(box.x + (20 * box.width) / 384, box.y + (11 * box.height) / 904)
    await expect(section.getByText(/^163 fans, 1 hidden/)).toBeVisible()
    await page.mouse.click(box.x + (20 * box.width) / 384, box.y + (11 * box.height) / 904)
    await expect(section.getByText(/^163 fans, 0 hidden/)).toBeVisible()
    // A box dragged over the top left corner (0-60, 0-30) hides the fans it touches; Hide every fan and Show every fan.
    const point = (x: number, y: number) => [box.x + (x * box.width) / 384, box.y + (y * box.height) / 904] as const
    await page.mouse.move(...point(1, 1))
    await page.mouse.down()
    await page.mouse.move(...point(30, 15), { steps: 4 })
    await page.mouse.move(...point(60, 30), { steps: 4 })
    await page.mouse.up()
    await expect(section.getByText(/^163 fans, [1-9]\d* hidden/)).toBeVisible()
    await section.getByRole('button', { name: 'Hide every fan' }).click()
    await expect(section.getByText(/^163 fans, 163 hidden/)).toBeVisible()
    await section.getByRole('button', { name: 'Show every fan' }).click()
    await expect(section.getByText(/^163 fans, 0 hidden/)).toBeVisible()
    await section.getByRole('button', { name: 'Put in the theme' }).click()
    await expect(section.getByText(/^\d+ fans over the changed stands were hidden/)).toBeVisible()
    await expect(section.getByText(/^163 fans, [1-9]\d* hidden/)).toBeVisible()
    await section.getByRole('button', { name: 'Show every fan' }).click()
    await expect(section.getByText(/^163 fans, 0 hidden/)).toBeVisible()
    // Another theme, by its name, then the original rink.
    await section.getByLabel('Rink theme').selectOption({ label: 'Empty arena' })
    await section.getByRole('button', { name: 'Put in the theme' }).click()
    await expect(section.getByText(/^Empty arena is in: the stands/)).toBeVisible()
    await section.getByRole('button', { name: 'Put back the original rink' }).click()
    await expect(section.getByRole('button', { name: 'Put back the original rink' })).toHaveCount(0)
  })

  test('exports the title screen picture, puts it back in, and puts the original back', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Game settings').click()
    await page.getByRole('tab', { name: 'Pictures' }).click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Title screen picture' }) })
    await expect(section.getByText("The original game's picture.")).toBeVisible()
    const png = await downloadFrom(page, section.getByRole('button', { name: 'Export as PNG' }))
    expect(png.suggestedFilename()).toBe('title_screen.png')
    await section.getByLabel('Import a title screen picture').setInputFiles(await png.path())
    await expect(section.getByText(/ is now the title screen's picture\./)).toBeVisible()
    await expect(section.getByText('A picture of your own.')).toBeVisible()
    await section.getByRole('button', { name: 'Put back the original', exact: true }).click()
    await expect(section.getByText("The original game's picture.")).toBeVisible()
    // Undo beside the notice takes the put-back away again, and then goes.
    await section.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(section.getByText('A picture of your own.')).toBeVisible()
    await expect(section.getByText('Undone: the title screen picture is as it was.')).toBeVisible()
    await expect(section.getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0)
    // Redo (the app's) brings the change back, but not this Undo beside the "Undone" notice.
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    await expect(section.getByText("The original game's picture.")).toBeVisible()
    await expect(section.getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0)
  })

  test("types the title screen's lettering, and puts the original back", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Game settings').click()
    await page.getByRole('tab', { name: 'Pictures' }).click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Title screen picture' }) })
    await expect(section.getByRole('button', { name: 'Put back the original lettering' })).toBeDisabled()
    await section.getByLabel('Lettering text').fill('GLHL HOCKEY 26')
    await section.getByRole('button', { name: 'Put in this text' }).click()
    await expect(section.getByText(/^“GLHL HOCKEY 26” is now the title screen's lettering\./)).toBeVisible()
    const png = await downloadFrom(page, section.getByRole('button', { name: 'Export the lettering as PNG' }))
    expect(png.suggestedFilename()).toBe('title_lettering.png')
    await section.getByLabel('Import a title lettering picture').setInputFiles(await png.path())
    await expect(section.getByText(/ is now the title screen's lettering\./)).toBeVisible()
    await section.getByRole('button', { name: 'Put back the original lettering' }).click()
    await expect(section.getByText(/^The original game's lettering is back\./)).toBeVisible()
    await section.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(section.getByText('Undone: the lettering is as it was.')).toBeVisible()
    await expect(section.getByRole('button', { name: 'Put back the original lettering' })).toBeEnabled()
  })

  test('exports and replaces team logos and banners', async ({ page }) => {
    await openRom(page)
    await team(page, 'Montreal Canadiens').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Logos and banners' }) })
    const pictures = section.locator('.picture')
    await expect(pictures).toHaveCount(4)
    const colourCount = (picture: Locator) =>
      picture.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data
        const seen = new Set<number>()
        for (let i = 0; i < data.length; i += 4) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
        return seen.size
      })
    for (let i = 0; i < 4; i++) await expect.poll(() => colourCount(pictures.nth(i))).toBeGreaterThan(2) // real pictures
    await shoot(section, { path: 'test-results/shots/pictures.png' })

    // Exporting gives a PNG of the right size, and importing it back is accepted.
    const rink = pictures.nth(0)
    const exported = await downloadFrom(page, rink.getByRole('button', { name: 'Export PNG' }))
    expect(exported.suggestedFilename()).toBe('Montreal_Canadiens_rink_logo.png')
    const png = readFileSync(await exported.path())
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([48, 32])
    await rink.locator('input[type=file]').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: png })
    await expect(section.getByText('Centre ice logo replaced')).toBeVisible()

    // A plain image of the right size replaces each picture.
    const plain = async (width: number, height: number) => {
      const url = await page.evaluate(
        ([w, h]) => {
          const canvas = document.createElement('canvas')
          canvas.width = w
          canvas.height = h
          const context = canvas.getContext('2d')!
          context.fillStyle = '#c00000'
          context.fillRect(0, 0, w, h)
          return canvas.toDataURL('image/png')
        },
        [width, height],
      )
      return { name: 'plain.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') }
    }
    await rink.locator('input[type=file]').setInputFiles(await plain(48, 32))
    await expect.poll(() => colourCount(rink)).toBe(1)
    await pictures.nth(1).locator('input[type=file]').setInputFiles(await plain(48, 48))
    await expect(section.getByText('Menu logo replaced.')).toBeVisible()
    await expect.poll(() => colourCount(pictures.nth(1))).toBe(1)
    await pictures.nth(3).locator('input[type=file]').setInputFiles(await plain(88, 16))
    await expect(section.getByText('In-game banner replaced.')).toBeVisible()

    // A busy menu banner does not fit the original ROM until the pictures are given more room.
    const busy = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 88
      canvas.height = 16
      const context = canvas.getContext('2d')!
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 88; x++) {
          context.fillStyle = (x * 7 + y * 13 + ((x * y) % 5)) % 3 ? '#ffffff' : '#000000'
          context.fillRect(x, y, 1, 1)
        }
      }
      return canvas.toDataURL('image/png')
    })
    const busyBanner = { name: 'busy.png', mimeType: 'image/png', buffer: Buffer.from(busy.split(',')[1], 'base64') }
    await pictures.nth(2).locator('input[type=file]').setInputFiles(busyBanner)
    await expect(section.getByText(/The menu banners share room for a set number of different squares of 8 by 8 pixels, and this change needs \d+ more/)).toBeVisible()
    await section.getByRole('button', { name: 'Give logos and banners more room (ROM grows to 2 MB)' }).click()
    await expect(section.getByText('now have room for any replacement')).toBeVisible()
    await pictures.nth(2).locator('input[type=file]').setInputFiles(busyBanner)
    await expect(section.getByText('Menu banner replaced.')).toBeVisible()
    await expect(section.getByRole('button', { name: /more room/ })).toBeHidden()

    // The wrong size is refused, with the size that is needed.
    await pictures.nth(2).locator('input[type=file]').setInputFiles(await plain(48, 48))
    await expect(section.getByText('This picture has to be 88 by 16, or bigger in the same shape.')).toBeVisible()
    // A logo of any size is shrunk to fit.
    await pictures.nth(1).locator('input[type=file]').setInputFiles(await plain(300, 200))
    await expect(section.getByText('The image was 300 by 200, so it was shrunk to fit 48 by 48.')).toBeVisible()

    // The replacements are in the downloaded ROM.
    const rom = readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())
    await romPicker(page).setInputFiles({ name: 'pictures.bin', mimeType: 'application/octet-stream', buffer: rom })
    await team(page, 'Montreal Canadiens').click()
    await expect.poll(() => colourCount(pictures.nth(0))).toBe(1)
    await expect.poll(() => colourCount(pictures.nth(1))).toBe(2) // its colour, and see-through above and below: it was wider than high
    await expect.poll(() => colourCount(pictures.nth(2))).toBe(2) // the busy black and white banner
    expect(rom.length).toBe(2097152)
    await team(page, 'Boston Bruins').click()
    await expect.poll(() => colourCount(pictures.nth(2))).toBeGreaterThan(2)
    await expect.poll(() => colourCount(pictures.nth(0))).toBeGreaterThan(2) // other teams are untouched
  })

  test('adds score logos for every team, in home and away colours, and takes them out again', async ({ page }) => {
    await openRom(page)
    await team(page, 'Boston Bruins').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Score logo' }) })
    await section.getByRole('button', { name: 'Add score logos for every team' }).click()
    await expect(section.locator('canvas.preview')).toHaveCount(2)
    await expect(section.getByText('The ROM grew to 2 MB to make room.')).toBeVisible()
    await shoot(section, { path: 'test-results/shots/genesis-score-logo.png' })
    await section.getByRole('button', { name: "Show Boston's letters instead" }).click()
    await expect(section.locator('canvas.preview')).toHaveCount(0)
    await section.getByRole('button', { name: 'Give Boston a score logo' }).click()
    await expect(section.locator('canvas.preview')).toHaveCount(2)
    await section.getByRole('button', { name: 'Take score logos out of this ROM' }).click()
    await expect(section.getByRole('button', { name: 'Add score logos for every team' })).toBeVisible()
  })

  test('opens a ROM whose code was moved, says why it cannot be saved, and turns the downloads off', async ({ page }) => {
    await openRom(page)
    const notice = page.locator('.cannot-save')
    const downloads = ['Download ROM', 'Download patch'].map((name) => page.getByRole('button', { name, exact: true }))
    await expect(notice).toHaveCount(0)
    for (const button of downloads) await expect(button).toBeEnabled()
    // Match Viewer's own ROM Bot ROMs have the end of the first 1 MB 50 bytes later.
    const bytes = Buffer.from(applyHacks(readRom(new Uint8Array(readFileSync(romPath))), { ...NO_HACKS, romBot: 'expert' }).bytes)
    bytes.copyWithin(0xf8168 + 50, 0xf8168, 0x100000 - 50)
    await romPicker(page).setInputFiles({ name: 'bot.bin', mimeType: 'application/octet-stream', buffer: bytes })
    await expect(notice).toContainText('turn on ROM bot on the Hacks page')
    await expect(teamList(page).locator('option')).toHaveCount(28)
    for (const button of downloads) await expect(button).toBeDisabled()
    // On every page, and gone with the next ROM.
    await entry(page, 'Hacks').click()
    await expect(notice).toBeVisible()
    await romPicker(page).setInputFiles(romPath)
    await expect(notice).toHaveCount(0)
    for (const button of downloads) await expect(button).toBeEnabled()
    // One of their own with nothing moved can be saved; its bot stays, and fighting is off, with the reason.
    const own = Buffer.from(applyHacks(readRom(new Uint8Array(readFileSync(romPath))), { ...NO_HACKS, romBot: 'expert' }).bytes)
    own[own.indexOf('ROMBOT94') + 8] = 5
    await romPicker(page).setInputFiles({ name: 'own.bin', mimeType: 'application/octet-stream', buffer: own })
    await expect(page.locator('input.rom-name')).toHaveValue('own')
    await expect(notice).toHaveCount(0)
    for (const button of downloads) await expect(button).toBeEnabled()
    await entry(page, 'Hacks').click()
    await expect(page.locator('#hack-romBot')).toContainText('the bot is already in it')
    await expect(page.locator('#hacks-fighting')).toContainText("Fighting can't go into this ROM")
    await expect(page.locator('#hack-fighting select')).toBeDisabled()
  })

  test('puts the current ROM bot in over an earlier one, or keeps that one where there is no room', async ({ page }) => {
    await openRom(page)
    // Opening the second ROM asks about the first one's changes.
    page.on('dialog', (dialog) => void dialog.accept())
    const main = page.locator('main')
    const button = main.locator('#hack-romBot').getByRole('button', { name: 'Put in the current version' })
    // A 2 MB ROM with ROM Bot 3.3 and `room` bytes left for a bot.
    const withEarlier = (room: number) => {
      const bytes = new Uint8Array(0x200000).fill(0xff)
      bytes.set(readFileSync(romPath))
      bytes.fill(0, 0x100000, 0x200000 - room)
      const rom = applyHacks(readRom(bytes), NO_HACKS)
      putRomBot(rom.bytes, 0x200000 - room + 4, 'hard', romBotVersions()[3])
      return Buffer.from(buildRom(rom))
    }
    for (const [name, room, says] of [
      ['full.bin', 20000, 'so it keeps the bot it has'],
      ['roomy.bin', 60000, "is now NOSE4Web's current version"],
    ] as const) {
      await romPicker(page).setInputFiles({ name, mimeType: 'application/octet-stream', buffer: withEarlier(room) })
      await expect(page.locator('input.rom-name')).toHaveValue(name.replace('.bin', ''))
      await entry(page, 'Hacks').click()
      await expect(main.getByLabel('ROM bot: a stronger computer opponent')).toHaveValue('hard')
      const more = main.locator('#hack-romBot details.more')
      if (!(await more.evaluate((d) => (d as HTMLDetailsElement).open))) await more.locator('summary').click()
      await button.click()
      await expect(main.getByText(says)).toBeVisible()
      await expect(button).toHaveCount(room === 20000 ? 1 : 0)
      await expect(main.getByLabel('ROM bot: a stronger computer opponent')).toHaveValue('hard')
    }
  })

  test("puts the ROM bot's level on Game Setup, where it can start on Original", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Hacks').click()
    const main = page.locator('main')
    const bot = main.getByLabel('ROM bot: a stronger computer opponent')
    const line = main.getByLabel("ROM bot's level on Game Setup")
    // Only with the bot on; Original only with the line on.
    await expect(line).toBeDisabled()
    await bot.selectOption('medium')
    await expect(bot.locator('option')).toHaveText(['Off', 'Easy', 'Medium', 'Hard', 'Expert'])
    await line.selectOption('on')
    await bot.selectOption('original')
    await main.getByRole('button', { name: /^Apply/ }).first().click()
    await expect(bot).toHaveValue('original')
    await expect(line).toHaveValue('on')
    await line.selectOption('off')
    await expect(bot).toHaveValue('expert')
    await line.selectOption('on')
    await bot.selectOption('off')
    await expect(line).toHaveValue('off')
    await expect(line).toBeDisabled()
  })

  test('keeps hack choices not applied while other pages show, says so, and asks before a download', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Hacks').click()
    const main = page.locator('main')
    const bar = main.locator('.pending-bar')
    const bleeding = main.locator('#hacks-looks').getByLabel('Head bleeding')
    // The list by Apply says what would change, and that the ROM would grow; chosen back, nothing waits.
    await bleeding.selectOption('on')
    await expect(main.getByText('Head bleeding: Off to On.')).toBeVisible()
    await expect(main.getByText('which grows it to 2 MB')).toBeVisible()
    await bleeding.selectOption('off')
    const rom = await guardsHackChoice(page, bleeding, 'on')
    expect(rom.length).toBe(2 * 1048576)
    await expect(page.getByText('Not downloaded yet')).toBeHidden()
    // The bar's own Apply and Set back.
    await bleeding.selectOption('off')
    await bar.getByRole('button', { name: 'Set back to the ROM' }).click()
    await expect(bleeding).toHaveValue('on')
    await bleeding.selectOption('off')
    await bar.getByRole('button', { name: 'Apply now' }).click()
    await expect(bar).toBeHidden()
    await expect(bleeding).toHaveValue('off')
    await expect(main.getByText('Nothing is set to change.')).toBeVisible()
  })

  test('keeps a trade and a bulk change not done while other pages show, says so, and asks before a download', async ({ page }) => {
    await openRom(page)
    await team(page, 'Boston Bruins').click()
    const bruin = await nameOf(rows(page, 'Skaters').first()).inputValue()
    await entry(page, 'Trade').click()
    const main = page.locator('main')
    await main.getByLabel('Second side of the trade').selectOption({ label: 'Free agents (0)' })
    await main.getByLabel(`${bruin} leaves Boston Bruins`).check()
    await entry(page, 'Bulk changes').click()
    const notice = page.locator('.pending-notice')
    await expect(notice).toHaveCount(1)
    await expect(notice).toContainText('Trade has 1 player selected, but the trade is not made.')
    // A Bulk changes form left as it starts is not work; one changed is. Until an attribute is chosen nobody would change.
    await expect(main.getByRole('button', { name: /^Apply to/ })).toHaveCount(0)
    await main.getByLabel('Attribute to change').selectOption({ label: 'Speed' })
    await entry(page, 'Help').click()
    // Both in the one bar.
    await expect(notice).toHaveCount(1)
    await expect(notice).toContainText('Trade has 1 player selected, but the trade is not made.')
    await expect(notice).toContainText(/Bulk changes has a change set up for \d+ players, but not applied\./)
    // A download asks first: Cancel downloads nothing.
    let asked = ''
    page.once('dialog', (dialog) => {
      asked = dialog.message()
      void dialog.dismiss()
    })
    expect(await downloadedAnyway(page, page.getByRole('button', { name: 'Download ROM' }))).toBe(false)
    expect(asked).toContain('Trade has 1 player selected')
    expect(asked).toContain('Bulk changes has a change')
    // Back on Trade, the tick is as it was left; made, its notice goes.
    await notice.getByRole('button', { name: 'Go to Trade' }).click()
    await expect(main.getByLabel(`${bruin} leaves Boston Bruins`)).toBeChecked()
    await expect(notice).toHaveCount(1)
    await main.getByRole('button', { name: 'Make this trade' }).click()
    await expect(entry(page, /^Trade/)).toHaveText('Trade (1 free)')
    await notice.getByRole('button', { name: 'Go to Bulk changes' }).click()
    await expect(main.getByLabel('Attribute to change').locator('option:checked')).toHaveText('Speed')
    await main.getByRole('button', { name: /^Apply to/ }).click()
    await expect(notice).toHaveCount(0)
    await entry(page, 'Help').click()
    await expect(notice).toHaveCount(0)
  })

  test("replaces a player's photo, chooses who it is for, and adds one", async ({ page }) => {
    await openRom(page)
    await team(page, 'Anaheim Mighty Ducks').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Player photos' }) })
    const photos = section.locator('.picture')
    await expect(photos).toHaveCount(6)
    await shoot(section, { path: 'test-results/shots/photos.png' })
    await expect(photos.nth(1).getByText(/The generic picture/)).toBeVisible()

    // An image of any size: a dark disc on white, 120 by 90.
    const url = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 120
      canvas.height = 90
      const context = canvas.getContext('2d')!
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, 120, 90)
      context.fillStyle = '#202020'
      context.beginPath()
      context.arc(60, 45, 30, 0, Math.PI * 2)
      context.fill()
      return canvas.toDataURL('image/png')
    })
    await section.getByLabel('Import photo 2').setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') })
    await expect(section.getByText(/replaced\. The image was 120 by 90: its middle square was shrunk to 48 by 48\./)).toBeVisible()
    await expect(photos.nth(1).getByText(/The generic picture/)).toBeHidden()
    const exported = await downloadFrom(page, photos.nth(1).getByRole('button', { name: 'Export PNG' }))
    expect(exported.suggestedFilename()).toMatch(/^Anaheim_Mighty_Ducks_.+_photo\.png$/)

    // Moved up while being drawn, it is still the one being drawn.
    const drawn = (await photos.nth(1).locator('strong').textContent())!.replace(/^\d+\. /, '')
    await photos.nth(1).getByRole('button', { name: 'Draw…' }).click()
    await expect(section.getByRole('heading', { name: `Drawing the photo of ${drawn}` })).toBeVisible()
    await section.getByRole('button', { name: 'Move photo 2 up' }).click()
    await expect(section.getByRole('heading', { name: `Drawing the photo of ${drawn}` })).toBeVisible()
    await section.getByRole('button', { name: 'Move photo 1 down' }).click()
    await expect(section.getByRole('heading', { name: `Drawing the photo of ${drawn}` })).toBeVisible()

    // Who it is for, and a seventh player added.
    const who = section.getByLabel('Photo 2 is for')
    const other = await who.locator('option').nth(4).getAttribute('value')
    await who.selectOption(other!)
    await expect(section.getByText(/Photo 2 is now for/)).toBeVisible()
    await section.getByLabel('Add a photo for').selectOption({ index: 1 })
    await expect(photos).toHaveCount(7)
    await photos.nth(6).getByRole('button', { name: 'Remove' }).click()
    await expect(photos).toHaveCount(6)
    await expect(photos.first().getByRole('button', { name: 'Remove' })).toBeDisabled()

    // Downloaded and opened again, the photo and its player are kept.
    const rom = readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())
    await romPicker(page).setInputFiles({ name: 'photos.bin', mimeType: 'application/octet-stream', buffer: rom })
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(section.getByLabel('Photo 2 is for')).toHaveValue(other!)
    await expect(photos.nth(1).getByText(/The generic picture/)).toBeHidden()
  })

  test('draws a logo pixel by pixel, a stroke at a time', async ({ page }) => {
    await openRom(page)
    await team(page, 'Montreal Canadiens').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Logos and banners' }) })
    const rink = section.locator('.picture').nth(0)
    await rink.getByRole('button', { name: 'Draw…' }).click()
    const editor = section.getByRole('group', { name: 'Draw the centre ice logo' })
    const canvas = editor.getByLabel('Centre ice logo, drawn large')
    const drag = async (from: [number, number], to: [number, number]) => {
      await canvas.scrollIntoViewIfNeeded()
      const box = (await canvas.boundingBox())!
      const at = (x: number, y: number) => [box.x + ((x + 0.5) * box.width) / 48, box.y + ((y + 0.5) * box.height) / 32] as const
      await page.mouse.move(...at(...from))
      await page.mouse.down()
      await page.mouse.move(...at(...to), { steps: 4 })
      await page.mouse.up()
    }
    const colourCount = () =>
      rink.locator('canvas').evaluate((c: HTMLCanvasElement) => {
        const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data
        const seen = new Set<number>()
        for (let i = 0; i < data.length; i += 4) if (data[i + 3]) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2])
        return seen.size
      })
    await expect.poll(colourCount).toBeGreaterThan(2)

    // A filled rectangle over the whole of it, in one colour: one stroke.
    await editor.getByRole('button', { name: 'Colour 2', exact: true }).click()
    await editor.getByRole('button', { name: 'Filled rectangle' }).click()
    await drag([0, 0], [47, 31])
    await expect.poll(colourCount).toBe(1)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect.poll(colourCount).toBeGreaterThan(2)

    // The pencil, mirrored, and the eraser.
    await editor.getByRole('button', { name: 'Pencil' }).click()
    await editor.getByRole('button', { name: 'Colour 3', exact: true }).click()
    await editor.getByLabel('Mirror left and right').check()
    await drag([2, 2], [2, 5])
    await editor.getByRole('button', { name: 'See-through' }).click()
    await drag([10, 20], [10, 20])
    await editor.getByLabel('Mirror left and right').uncheck()
    await editor.getByRole('button', { name: 'Move right' }).click()
    await shoot(section, { path: 'test-results/shots/draw-logo.png' })
    await editor.getByRole('button', { name: 'Done drawing' }).click()
    await expect(editor).toBeHidden()

    const rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    const montreal = rom.teams.findIndex((t) => t.names.some((name) => name === 'Montreal'))
    const logo = rinkLogo(rom, montreal)
    const pixel = (x: number, y: number) => logo.pixels[y * logo.width + x]
    // Moved one to the right: the strokes at x 2 and 45 are now at 3 and 46, and nothing is at 0.
    for (let y = 2; y <= 5; y++) expect([pixel(3, y), pixel(46, y)]).toEqual([3, 3])
    expect([pixel(11, 20), pixel(38, 20)]).toEqual([0, 0])
    for (let y = 0; y < 32; y++) expect(pixel(0, y)).toBe(0)

    // The Changes page lists the drawn logo.
    await expect(entry(page, /^Changes/)).toHaveText('Changes (1)')
    await entry(page, /^Changes/).click()
    await expect(page.locator('main').getByText('Centre ice logo changed.')).toBeVisible()
  })

  test('marks jersey numbers two players on a team share', async ({ page }) => {
    await openRom(page)
    await team(page, 'Boston Bruins').click()
    const skaters = rows(page, 'Skaters')
    const number = (row: Locator) => row.getByLabel(/^Jersey number of/)
    await expect(page.locator('input.num.shared')).toHaveCount(0)
    const first = await number(skaters.nth(0)).inputValue()
    const firstName = await nameOf(skaters.nth(0)).inputValue()
    const secondName = await nameOf(skaters.nth(1)).inputValue()
    await number(skaters.nth(1)).fill(first)
    await expect(page.locator('input.num.shared')).toHaveCount(2)
    await expect(number(skaters.nth(0))).toHaveAttribute('title', `${secondName} wears number ${first} too.`)
    await expect(number(skaters.nth(1))).toHaveAttribute('title', `${firstName} wears number ${first} too.`)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.locator('input.num.shared')).toHaveCount(0)
  })

  test('types a number the way a person does: replaced, emptied and retyped, stepped with plus and minus', async ({ page }) => {
    await openRom(page)
    await team(page, 'Boston Bruins').click()
    const number = rows(page, 'Skaters').first().getByLabel(/^Jersey number of/)
    // Clicking in selects the number, so typing replaces it.
    await number.click()
    await page.keyboard.type('7')
    await expect(number).toHaveValue('7')
    await number.blur()
    await expect(number).toHaveValue('07')
    // Emptied, the box stays empty (and marked) until a number is typed.
    await number.click()
    await page.keyboard.press('Backspace')
    await expect(number).toHaveValue('')
    await expect(number).toHaveAttribute('aria-invalid', 'true')
    await page.keyboard.type('44')
    await expect(number).toHaveValue('44')
    // Plus and minus step it, as they do the ratings; in the roster the arrows still go to the row below.
    await page.keyboard.press('+')
    await expect(number).toHaveValue('45')
    await page.keyboard.press('-')
    await page.keyboard.press('-')
    await expect(number).toHaveValue('43')
    await page.keyboard.press('ArrowDown')
    await expect(rows(page, 'Skaters').nth(1).getByLabel(/^Jersey number of/)).toBeFocused()
    await expect(number).toHaveValue('43')
    // A box whose number has a lowest value: typing 12 on the way through 1 does not snap it.
    await entry(page, 'Game settings').click()
    const teamsInMenu = page.getByLabel(/Teams in the menu/)
    await expect(teamsInMenu).toHaveCount(1)
    await teamsInMenu.click()
    await page.keyboard.type('12')
    await teamsInMenu.blur()
    await expect(teamsInMenu).toHaveValue('12')
    const overtime = page.locator('tr').filter({ hasText: 'Overtime' }).locator('input')
    await overtime.click()
    await page.keyboard.type('300')
    await page.keyboard.press('ArrowUp')
    await overtime.blur()
    await expect(overtime).toHaveValue('301')
  })

  test('moves a player to another team', async ({ page }) => {
    await openRom(page)
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    await team(page, 'Boston Bruins').click()
    const source = rows(page, 'Skaters').first()
    const movedName = await nameOf(source).inputValue()
    await tick(source)
    await page.getByLabel('Team to move players to').selectOption({ label: 'Anaheim Mighty Ducks' })
    await page.getByRole('button', { name: 'Move selected to' }).click()
    await expect(page.getByText('Moved 1 player to Anaheim Mighty Ducks.')).toBeVisible()
    await expect(rows(page, 'Skaters')).toHaveCount(22)

    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(rows(page, 'Skaters')).toHaveCount(17)
    await expect(page.locator(`input.name[value="${movedName}"]`)).toHaveCount(1)
    // Nothing the checker counts as a problem, so the entry carries no number.
    await expect(entry(page, 'Check ROM')).toHaveText('Check ROM')
  })

  test('rates each line and the team, and keeps the ratings up to date as the team changes', async ({ page }) => {
    await openRom(page)
    await team(page, 'Montreal Canadiens').click()
    const lines = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) })
    const overall = async () => Number((await lines.getByText(/^Overall /).textContent())!.replace('Overall ', ''))
    const rating = (l: number) => lines.locator('tbody tr').nth(l).locator('td').last()
    const before = await overall()
    expect(before).toBeGreaterThan(40)
    await expect(rating(1)).toHaveText(/^\d+\.\d$/)
    await expect(rating(1)).toHaveAttribute('title', /^Forwards \d+\.\d, defence \d+\.\d$/)

    // Sc1's centre swapped for the last player on the roster: the line and the team change at once.
    const sc1 = await rating(1).textContent()
    const last = String(await lines.locator('tbody tr').nth(1).locator('select').nth(4).locator('option').last().getAttribute('value'))
    await lines.locator('tbody tr').nth(1).locator('select').nth(4).selectOption(last)
    await expect(rating(1)).not.toHaveText(sc1!)
    await expect.poll(overall).not.toBe(before)

    // So does a change to a player's ratings: every skater's Speed at its lowest.
    const changed = await overall()
    for (const row of await rows(page, 'Skaters').all()) await row.locator('select.attribute').nth(2).selectOption({ index: 0 })
    await expect.poll(overall).toBeLessThan(changed)

    // And the League page shows the same overall.
    const now = await overall()
    await entry(page, 'League').click()
    const table = leagueTable(page)
    const montreal = table.locator('tbody tr').filter({ hasText: 'Montreal Canadiens' })
    await expect(montreal.locator('td').nth(1)).toHaveText(now.toFixed(1))
  })

  test("puts two teams side by side, shows how balanced the league is, and sets every team's home and away ratings and lines", async ({ page }) => {
    await openRom(page)
    await entry(page, 'League').click()
    const matchup = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Two teams side by side' }) })
    await page.getByLabel('First team to compare').selectOption({ label: 'Montreal Canadiens' })
    await page.getByLabel('Second team to compare').selectOption({ label: 'Los Angeles Kings' })
    await expect(matchup.locator('thead')).toContainText('Montreal Canadiens')
    await expect(matchup.locator('thead')).toContainText('Los Angeles Kings')
    // Strength, overall, every line, the goalie, the forwards, the defence and the best goalie.
    await expect(matchup.locator('tbody tr')).toHaveCount(1 + 1 + 8 + 4)
    await expect(matchup.locator('tbody tr').first()).toContainText('Strength')
    const overallRow = matchup.locator('tbody tr').nth(1).locator('td')
    const [montreal, kings, difference] = await overallRow.allTextContents()
    expect(Number(difference)).toBeCloseTo(Number(montreal) - Number(kings), 1)
    // The same overall as the table of every team.
    await expect(leagueTable(page).locator('tbody tr').filter({ hasText: 'Montreal Canadiens' }).locator('td').nth(1)).toHaveText(montreal)

    const balance = page.locator('section').filter({ has: page.getByRole('heading', { name: 'League balance' }) })
    await expect(balance.getByText(/^Average \d+\.\d; the best team is \d+\.\d above the weakest; standard deviation \d+\.\d\./)).toBeVisible()
    const ratings = await balance.locator('tbody tr td:nth-child(2)').evaluateAll((cells) => cells.map((c) => Number(c.textContent)))
    // The two All-Star teams are left out unless asked for.
    expect(ratings).toHaveLength(26)
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a))
    await expect(balance.getByRole('button', { name: 'All Stars East' })).toHaveCount(0)
    await expect(balance.locator('td.high').first()).toBeVisible()
    await expect(balance.locator('td.low').first()).toBeVisible()
    await page.getByLabel('Measured by').selectOption({ label: 'First line (without line changes)' })
    await page.getByLabel('Count the All-Star teams').check()
    await expect(balance.locator('tbody tr')).toHaveCount(28)
    await shoot(matchup, { path: 'test-results/shots/league-matchup.png' })
    await shoot(balance, { path: 'test-results/shots/league-balance.png' })

    // Home and away, on Bulk changes: the original game's differ by team; one pair for every team, and Undo takes it back.
    await entry(page, 'Bulk changes').click()
    const homeAway = page.locator('#home-away')
    await expect(homeAway.getByText('Every team has the same pair.')).toHaveCount(0)
    await page.getByLabel('Home rating for every team').selectOption('1')
    await page.getByLabel('Away rating for every team').selectOption('1')
    await homeAway.getByRole('button', { name: 'Set for every team' }).click()
    await expect(homeAway.getByText(/^Now: Home 1 \(28 teams\); Away 1 \(28 teams\)\. Every team has the same pair\./)).toBeVisible()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(homeAway.getByText('Every team has the same pair.')).toHaveCount(0)

    // Lines for every team: the original game has no broken line; building them all, then Undo puts Boston's back.
    const lineValues = () =>
      page
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) })
        .locator('tbody select')
        .evaluateAll((selects) => selects.map((s) => (s as HTMLSelectElement).value))
    await team(page, 'Boston Bruins').click()
    const bostonLines = await lineValues()
    expect(bostonLines.length).toBeGreaterThan(0)
    await entry(page, 'Bulk changes').click()
    const builder = page.locator('#line-builder')
    await expect(builder.getByText('No team has a broken line.')).toBeVisible()
    await expect(builder.getByRole('button', { name: 'Fix broken lines only' })).toBeDisabled()
    await builder.getByRole('button', { name: "Build every team's lines" }).click()
    await expect(builder.getByText(/^Built \d+ lines on 28 teams\. Undo takes it back\./)).toBeVisible()
    await team(page, 'Boston Bruins').click()
    await expect.poll(lineValues).not.toEqual(bostonLines)
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect.poll(lineValues).toEqual(bostonLines)

    // One team's: its page builds the ticked lines or all of them, and says which changed.
    await team(page, 'Boston Bruins').click()
    await page.getByRole('button', { name: 'Build all lines' }).click()
    await expect(page.getByText(/^Built from the ratings: (NLC|Sc1|Sc2|Chk|PP1|PP2|PK1|PK2)(, (NLC|Sc1|Sc2|Chk|PP1|PP2|PK1|PK2))*\. Undo takes it back\./)).toBeVisible()
    await page.getByRole('button', { name: 'Build all lines' }).click()
    await expect(page.getByText('Already as the builder makes them.')).toBeVisible()
    // Wingers on their off side: a different build, then back.
    await page.getByLabel('Wingers for the line builder').selectOption('off')
    await page.getByRole('button', { name: 'Build all lines' }).click()
    await expect(page.getByText(/^Built from the ratings: /)).toBeVisible()
    await page.getByLabel('Wingers for the line builder').selectOption('shooting')
    await expect(page.getByRole('button', { name: 'Fix broken lines' })).toBeDisabled()
  })

  test('sorts and filters the roster without changing it', async ({ page }) => {
    await openRom(page)
    const names = () => rows(page, 'Skaters').locator('input.name').evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value))
    const original = await names()

    await page.getByLabel('Show in order of').selectOption({ label: 'First name' })
    // As the app sorts: lower case, by character code, ties in roster order.
    const byName = (a: string, b: string) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0)
    await expect.poll(names).toEqual([...original].sort(byName))
    await expect(rows(page, 'Skaters').first().getByRole('button', { name: '↓' })).toBeDisabled()

    await page.getByLabel('Find').fill(original[3].slice(0, 5))
    await expect.poll(async () => (await names()).length).toBeLessThan(original.length)
    expect(await names()).toContain(original[3])

    await page.getByLabel('Find').fill('')
    await page.getByLabel('Show in order of').selectOption({ label: 'Roster order' })
    await expect.poll(names).toEqual(original)
    await expect(page.getByText('Not downloaded yet')).toBeHidden()
  })

  test('drags a player to another place in the roster', async ({ page }) => {
    await openRom(page)
    const names = () => rows(page, 'Skaters').locator('input.name').evaluateAll((inputs) => inputs.map((i) => (i as HTMLInputElement).value))
    const original = await names()
    const grip = (row: number) => rows(page, 'Skaters').nth(row).locator('td.grip')

    // The second skater dragged onto the sixth's row takes its place; those between move up one.
    await grip(1).dragTo(rows(page, 'Skaters').nth(5))
    await expect.poll(names).toEqual([original[0], ...original.slice(2, 6), original[1], ...original.slice(6)])
    // And back up again.
    await grip(5).dragTo(rows(page, 'Skaters').nth(1))
    await expect.poll(names).toEqual(original)
    await expect(rows(page, 'Skaters').locator('tr.dragged, tr.drop-above, tr.drop-below')).toHaveCount(0)

    // Sorted, the place numbers cannot be dragged.
    await page.getByLabel('Show in order of').selectOption({ label: 'First name' })
    await expect(rows(page, 'Skaters').locator('td.grip')).toHaveCount(0)
  })

  test("exports the league website's players file", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Spreadsheet files').click()
    const file = await downloadFrom(page, page.getByRole('button', { name: 'Export nhl94_website_players.csv' }))
    expect(file.suggestedFilename()).toBe('nhl94_website_players.csv')
    const lines = readFileSync(await file.path(), 'utf8').trim().split('\n')
    expect(lines[0]).toBe('First,Last,Team,Pos,JNo,Ovr,Wgt,Agl,Spd,OfA,DfA,ShP-PkC,Chk,Hnd,StH,ShA,End-StR,Rgh-StL,Pas-GlR,Agr-GlL')
    expect(lines[1]).toMatch(/^Guy,Hebert,ANH,G,29,\d+,/)
  })

  test('exports and imports an Excel workbook and a set of CSV files', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Spreadsheet files').click()

    const workbook = await downloadFrom(page, page.getByRole('button', { name: 'Export nhl94.xlsx' }))
    expect(workbook.suggestedFilename()).toBe('nhl94.xlsx')
    await page.locator('input[type=file][accept=".xlsx"]').setInputFiles({
      name: 'Season_9.xlsx',
      mimeType: 'application/octet-stream',
      buffer: readFileSync(await workbook.path()),
    })
    await expect(page.locator('.outcome')).toContainText('Imported Season_9.xlsx')
    await expect(page.locator('.outcome li')).toHaveCount(11)
    await expect(page.locator('.outcome')).not.toHaveClass(/error/)
    await expect(page.locator('input.rom-name')).toHaveValue('Season_9')

    const downloads: Download[] = []
    page.on('download', (download) => downloads.push(download))
    await page.getByRole('button', { name: 'Export all 11 files' }).click()
    await expect.poll(() => downloads.length, { timeout: 15000 }).toBe(11)
    expect(downloads.map((d) => d.suggestedFilename()).sort()).toContain('Season_9_players.csv')

    const files = await Promise.all(
      downloads.map(async (d) => ({
        name: d.suggestedFilename().replace('Season_9_', 'Season_10_'),
        mimeType: 'text/csv',
        buffer: readFileSync(await d.path()),
      })),
    )
    await page.locator('input[type=file][accept*=".csv"]').setInputFiles(files)
    await expect(page.locator('.outcome')).toContainText('Imported 11 files')
    await expect(page.locator('input.rom-name')).toHaveValue('Season_10')
    await shoot(page, { path: 'test-results/shots/spreadsheets.png', fullPage: true })

    await page.locator('input[type=file][accept*=".csv"]').setInputFiles({
      name: 'Season_10_players.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Team,Name\r\n1,Bob\r\n'),
    })
    await expect(page.locator('.outcome.error')).toContainText('Nothing was imported')
  })

  test("changes every team's organ songs by number in the songs file, the song list naming them", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Spreadsheet files').click()
    const row = (title: string) => page.locator('tr').filter({ has: page.locator('strong', { hasText: new RegExp(`^${title}$`) }) })
    const list = await downloadFrom(page, row('Song list').getByRole('button', { name: 'Export CSV' }))
    expect(list.suggestedFilename()).toBe('nhl94_songlist.csv')
    expect(readFileSync(await list.path(), 'utf8')).toContain('17,Brass Bonanza (HFD)')
    const file = await downloadFrom(page, row('Organ songs').getByRole('button', { name: 'Export CSV' }))
    expect(file.suggestedFilename()).toBe('nhl94_songs.csv')
    const lines = readFileSync(await file.path(), 'utf8').split(/\r?\n/)
    // Boston: $31 $32 $30 Random $5A $31. Its home goal becomes 17, Brass Bonanza.
    expect(lines[2]).toBe('2,Boston Bruins,2,3,1,0,43,2')
    lines[2] = '2,Boston Bruins,2,3,1,17,43,2'
    await page.locator('input[type=file][accept*=".csv"]').setInputFiles({ name: 'nhl94_songs.csv', mimeType: 'text/csv', buffer: Buffer.from(lines.join('\r\n')) })
    await expect(page.locator('.outcome')).toContainText('Updated the songs of 1 team.')
    await team(page, 'Boston Bruins').click()
    await expect(page.getByLabel('Organ song: Home goal').locator('option:checked')).toHaveText('17. Brass Bonanza (HFD)')
  })

  test('edits game settings, then checks and compares the ROM', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Game settings').click()
    const overtime = page.locator('tr').filter({ hasText: 'Overtime' }).locator('input')
    await overtime.fill('300')
    await shoot(page, { path: 'test-results/shots/settings.png', fullPage: true })
    // The title screen credits, a box for each page.
    await expect(page.getByLabel('Credits page 1', { exact: true })).toHaveValue('$ 1993 Electronic Arts\nLicensed by\nSega Enterprises Ltd.')
    await expect(page.getByText('934 of 934 bytes used.')).toBeVisible()
    await page.getByLabel('Credits page 3', { exact: true }).fill('Programmed by\nMark Lesser\nand Our League')
    // A line of 14 letters takes 16 bytes.
    await expect(page.getByText('950 of 934 bytes used. Too long: the credits are not written until they fit.')).toBeVisible()
    // Page 4 (Graphics by, Doug Wike: 26 bytes) emptied to one blank line (2 bytes).
    await page.getByLabel('Credits page 4', { exact: true }).fill('')
    await expect(page.getByText('926 of 934 bytes used.', { exact: true })).toBeVisible()

    // The original game passes the check.
    await entry(page, 'Check ROM').click()
    await expect(page.getByText('Nothing to report.')).toBeVisible()

    // The penalty-kill lines' RW, hidden in the game's Edit Lines, is the short-handed extra skater (Genesis too).
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(page.getByLabel('RW on line PK2')).toHaveClass('hidden-slot')
    await expect(page.getByLabel('RW on line PP1')).not.toHaveClass('hidden-slot')

    // Anaheim's first line: left wing offers only forwards, and the centre
    // chosen for it swaps places with them rather than being on the line twice.
    const lines = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) })
    const nlc = lines.locator('tbody tr').first().locator('select')
    // Anaheim's 16 skaters are 9 forwards and 7 defence; the extra attacker is a forward too.
    await expect(nlc.nth(3).locator('option')).toHaveCount(9)
    await expect(nlc.nth(1).locator('option')).toHaveCount(7)
    await expect(nlc.nth(6).locator('option')).toHaveCount(9)
    const [wing, centre] = [await nlc.nth(3).inputValue(), await nlc.nth(4).inputValue()]
    await nlc.nth(3).selectOption(centre)
    await expect(nlc.nth(3)).toHaveValue(centre)
    await expect(nlc.nth(4)).toHaveValue(wing)
    await expect(page.locator('select.shared')).toHaveCount(0)

    // A goalie with no name is a problem.
    await nameOf(rows(page, 'Goalies').first()).fill('')
    await expect(entry(page, /Check ROM/)).toHaveText('Check ROM (1)')
    await entry(page, /Check ROM/).click()
    await expect(page.getByRole('heading', { name: 'Likely to cause trouble in the game (1)' })).toBeVisible()
    await expect(page.getByText('Player 1 has no name.')).toBeVisible()
    await shoot(page, { path: 'test-results/shots/check.png', fullPage: true })
    await page.locator('main').getByRole('button', { name: 'Anaheim Mighty Ducks' }).first().click()
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('')

    await entry(page, 'Compare ROMs').click()
    await page.locator('main input[type=file]').setInputFiles(romPath)
    await expect(page.getByText('Overtime: 600 to 300 seconds.')).toBeVisible()
    await expect(page.locator('main h3')).toHaveText(['For the league', 'Everything, team by team', 'Anaheim Mighty Ducks', 'Clock', 'Title screen credits'])
    await expect(page.getByText(/^Line NLC: LW .* to .*\.$/)).toBeVisible()
    await expect(page.getByText('Page 3: Programmed by / Mark Lesser / and Our League.')).toBeVisible()
    await shoot(page, { path: 'test-results/shots/compare.png', fullPage: true })
  })

  test('copies a playoff draw over another', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Game settings').click()
    const draws = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Playoff draws' }) })
    const drawRows = draws.locator('tbody tr')
    const values = (row: Locator) => row.locator('select').evaluateAll((selects) => selects.map((s) => (s as HTMLSelectElement).value))
    const first = await values(drawRows.nth(0))
    expect(await values(drawRows.nth(1))).not.toEqual(first)

    await tick(drawRows.nth(0))
    await draws.getByRole('button', { name: 'Copy selected' }).click()
    await drawRows.nth(0).locator('input[type=checkbox]').uncheck()
    await tick(drawRows.nth(1))
    await draws.getByRole('button', { name: 'Paste over selected' }).click()
    await expect(draws.getByText('Pasted.')).toBeVisible()
    await expect.poll(() => values(drawRows.nth(1))).toEqual(first)
  })

  test('moves teams, with the menu choices and the team list following', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Bulk changes').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Move teams' }) })
    // The original game's teams are in alphabetical order already.
    const sort = section.getByRole('button', { name: 'Put the first 26 teams in alphabetical order' })
    await expect(sort).toBeDisabled()
    await section.getByLabel('Move Boston Bruins to number').selectOption({ label: 'To 5' })
    await expect(section.getByText('Boston Bruins is now team 5. Undo takes it back.')).toBeVisible()
    const teamAt = (n: number) => section.locator('tbody tr').nth(n).locator('td').nth(1)
    await expect(teamAt(4)).toHaveText('Boston Bruins')
    await section.getByRole('button', { name: 'Move Boston Bruins up' }).click()
    await expect(teamAt(3)).toHaveText('Boston Bruins')
    await shoot(section, { path: 'test-results/shots/move-teams.png' })
    // Each team is compared with itself as opened: nothing to reset, and no change but the move.
    await team(page, 'Boston Bruins').click()
    await expect(page.getByRole('button', { name: 'Reset whole team' })).toBeDisabled()
    await team(page, 'Calgary Flames').click()
    await expect(page.getByRole('button', { name: 'Reset whole team' })).toBeDisabled()
    await expect(entry(page, /^Changes/)).toHaveText('Changes (1)')
    // Undoing and redoing the move, the page stays on its team.
    await team(page, 'Boston Bruins').click()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(teamList(page).locator('option:checked')).toHaveText('Boston Bruins')
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    await expect(teamList(page).locator('option:checked')).toHaveText('Boston Bruins')
    await entry(page, 'Bulk changes').click()
    // Sorting puts it back, and so does putting back the ROM's order.
    await sort.click()
    await expect(section.getByText('The first 26 teams are now in alphabetical order.', { exact: false })).toBeVisible()
    await expect(teamAt(1)).toHaveText('Boston Bruins')
    await expect(section.getByRole('button', { name: 'Put the teams back as the ROM had them' })).toHaveCount(0)
    // Moving the All-Star team to the front, then back.
    await section.getByLabel('Move All Stars East to number').selectOption({ label: 'To 1' })
    await expect(teamAt(0)).toHaveText('All Stars East')
    await section.getByRole('button', { name: 'Put the teams back as the ROM had them' }).click()
    await expect(teamAt(0)).toHaveText('Anaheim Mighty Ducks')
    await entry(page, 'Check ROM').click()
    await expect(page.getByText('Nothing to report.')).toBeVisible()
  })

  test('replaces the splash screen with a picture, and puts the original back', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Game settings').click()
    const splash = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Splash screen' }) })
    await expect(splash.getByText("The original game's screen.")).toBeVisible()
    const png = await downloadFrom(page, splash.getByRole('button', { name: 'Export as PNG' }))
    expect(png.suggestedFilename()).toBe('splash_screen.png')
    await splash.locator('input[type=file]').setInputFiles(await png.path())
    await expect(splash.getByText(/is now the splash screen/)).toBeVisible()
    await expect(splash.getByText('A picture of your own.')).toBeVisible()
    await splash.getByRole('button', { name: 'Put back the original' }).click()
    await expect(splash.getByText("The original game's screen.")).toBeVisible()
  })

  test("replaces the Stanley Cup screen's background and cup with a picture each, and puts the originals back", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Game settings').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Stanley Cup screen' }) })
    await expect(section.getByText('The same background as the other screens.')).toBeVisible()
    await expect(section.getByText("The original game's cup.")).toBeVisible()
    const background = await downloadFrom(page, section.getByRole('button', { name: 'Export the background as PNG' }))
    expect(background.suggestedFilename()).toBe('stanley_cup_background.png')
    const cup = await downloadFrom(page, section.getByRole('button', { name: 'Export the cup as PNG' }))
    expect(cup.suggestedFilename()).toBe('stanley_cup.png')
    await section.getByLabel('Import a Stanley Cup screen background').setInputFiles(await background.path())
    await expect(section.getByText(/is now the Stanley Cup screen's background\. It takes \d+ of the 661 squares/)).toBeVisible()
    await expect(section.getByText('A background of its own.')).toBeVisible()
    await section.getByLabel('Import a cup', { exact: true }).setInputFiles(await cup.path())
    await expect(section.getByText(/is now the cup\./)).toBeVisible()
    await expect(section.getByText('A cup of its own.')).toBeVisible()
    await section.getByRole('button', { name: 'Put back the original background' }).click()
    await expect(section.getByText('The same background as the other screens.')).toBeVisible()
    await section.getByRole('button', { name: 'Put back the original cup' }).click()
    await expect(section.getByText("The original game's cup.")).toBeVisible()
  })

  test('exports an organ song as MIDI, replaces another with it, and puts the original back', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Music').click()
    const songs = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Organ songs' }) })
    const brass = songs.locator('tr').filter({ hasText: 'Brass Bonanza (HFD)' })
    // Who uses each song, and the ones nobody does, to replace first.
    await expect(songs.getByText(/^2 songs are used by no team and not picked by Random, so replacing one changes nothing else: 51, 67\./)).toBeVisible()
    await expect(brass).toContainText('HFD')
    await expect(songs.locator('tr').filter({ hasText: 'Go Team Go [C] (Longer)' })).toContainText('No team: a good one to replace')
    const midi = await downloadFrom(page, brass.getByRole('button', { name: 'Export MIDI' }))
    expect(midi.suggestedFilename()).toBe('song_17.mid')
    await songs.getByLabel('Replace song 2', { exact: true }).setInputFiles(await midi.path())
    await expect(songs.getByText(/^Song 2 is now "Brass Bonanza \(HFD\)", \d:\d\d long, on the organ\./)).toBeVisible()
    const second = songs.locator('tbody tr').nth(1)
    await expect(second).toContainText('Brass Bonanza (HFD) (in place of Here We Go [E-flat] (BOS))')
    // The team pages offer it by its name.
    await team(page, 'Boston Bruins').click()
    await expect(page.getByLabel('Organ song: Home goal').locator('option', { hasText: '2. Brass Bonanza (HFD) (in place of' })).toHaveCount(1)
    await entry(page, 'Music').click()
    await second.getByRole('button', { name: 'Put back the original' }).click()
    await expect(second).toContainText('Here We Go [E-flat] (BOS)')
    await expect(second.getByRole('button', { name: 'Put back the original' })).toHaveCount(0)
  })

  test('edits an organ song and a piece of game music in the music editor, and puts them in', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Music').click()
    const songs = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Organ songs' }) })
    const second = songs.locator('tbody tr').nth(1)
    const pitches = async (file: Download) => readMidi(new Uint8Array(readFileSync(await file.path()))).notes.map((n) => n.note).sort((a, b) => a - b)
    const original = await pitches(await downloadFrom(page, second.getByRole('button', { name: 'Export MIDI' })))
    await second.getByRole('button', { name: 'Edit…' }).click()
    const editor = songs.locator('.music-editor')
    await expect(editor.getByText('Editing the notes for song 2.')).toBeVisible()
    await expect(editor.getByRole('status')).toContainText('the organ plays 4 notes at once, and no drums.')
    const notes = Number((await editor.getByRole('status').textContent())!.match(/(\d+) notes,/)![1])
    // All the notes an octave up, then all deleted; undo brings them back, redo takes them out again.
    const roll = editor.getByLabel('Piano roll')
    await roll.focus()
    await page.keyboard.press('Control+a')
    await expect(editor.getByRole('status')).toContainText(`Picked: ${notes} notes.`)
    await page.keyboard.press('Shift+ArrowUp')
    await roll.click({ position: { x: 2, y: 2 } })
    await editor.getByRole('button', { name: 'Pick all' }).first().click()
    await editor.getByRole('button', { name: 'Delete', exact: true }).click()
    await expect(editor.getByRole('status')).toContainText(' 0 notes,')
    await editor.getByRole('button', { name: 'Undo' }).click()
    await expect(editor.getByRole('status')).toContainText(`${notes} notes`)
    await editor.getByRole('button', { name: 'Redo' }).click()
    await expect(editor.getByRole('status')).toContainText(' 0 notes,')
    await editor.getByRole('button', { name: 'Undo' }).click()
    await expect(editor.getByRole('status')).toContainText(`${notes} notes`)
    await editor.getByRole('button', { name: 'Play' }).click()
    await expect(editor.locator('.song-controls')).toContainText('Playing')
    await editor.getByRole('button', { name: 'Stop' }).first().click()
    await editor.getByLabel('Name of the music').fill('Higher')
    const midi = await downloadFrom(page, editor.getByRole('button', { name: 'Save as MIDI' }))
    expect(midi.suggestedFilename()).toBe('Higher.mid')
    expect(await pitches(midi)).toEqual(original.map((note) => note + 12))
    await editor.getByRole('button', { name: 'Put it in' }).click()
    await expect(songs.getByText(/^Song 2 is now "Higher", \d:\d\d long, on the organ\./)).toBeVisible()
    await expect(editor).toHaveCount(0)
    await expect(second).toContainText('Higher (in place of Here We Go [E-flat] (BOS))')

    // The title music, too fast, then on to choosing its instruments.
    const music = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Game music' }) })
    await music.locator('tr').filter({ hasText: 'Title music' }).getByRole('button', { name: 'Edit…' }).click()
    const pieceEditor = music.locator('.music-editor')
    await expect(pieceEditor.getByText('Editing the notes for the title music.')).toBeVisible()
    await pieceEditor.getByLabel('Speed in per cent').fill('200')
    await pieceEditor.getByRole('button', { name: 'Change the speed' }).click()
    await expect(pieceEditor.getByRole('status')).toContainText('0:36.')
    await pieceEditor.getByRole('button', { name: 'Play' }).click()
    await expect(pieceEditor.locator('.song-controls')).toContainText('Playing')
    await pieceEditor.getByRole('button', { name: 'Choose the instruments' }).click()
    await expect(music.getByText(/^Replacing the title music with "Title music"/)).toBeVisible()
    await music.getByRole('button', { name: 'Put it in' }).click()
    await expect(music.getByText(/^The title music is now "Title music", 0:3\d long/)).toBeVisible()
  })

  test("lists the game's other music, plays a piece and exports it as MIDI", async ({ page }) => {
    await openRom(page)
    await entry(page, 'Music').click()
    const music = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Game music' }) })
    await expect(music.locator('tbody tr')).toHaveCount(3)
    const title = music.locator('tr').filter({ hasText: 'Title music' })
    await expect(title).toContainText('The title screen and the main menu')
    await expect(title).toContainText('1:13')
    await title.getByRole('button', { name: 'Play' }).click()
    await expect(music.locator('.song-controls')).toContainText('Playing Title music')
    await title.getByRole('button', { name: 'Stop' }).click()
    const midi = await downloadFrom(page, music.locator('tr').filter({ hasText: 'Scouting report music' }).getByRole('button', { name: 'Export MIDI' }))
    expect(midi.suggestedFilename()).toBe('scouting_report_music.mid')
    // The scouting report's music in place of the title music: its parts on the game's instruments, chosen first by
    // the editor, one changed by hand.
    await music.getByLabel('Replace the title music').setInputFiles(await midi.path())
    await expect(music.getByText(/^Replacing the title music with/)).toBeVisible()
    await expect(music.getByLabel('Part on MIDI channel 10')).toHaveValue('drums')
    await music.getByLabel('Part on MIDI channel 1', { exact: true }).selectOption({ label: 'Organ (the organ songs)' })
    await music.getByRole('button', { name: 'Put it in' }).click()
    await expect(music.getByText(/^The title music is now "Scouting report music", \d:\d\d long, playing again from the start when it ends\./)).toBeVisible()
    const replaced = music.locator('tbody tr').first()
    await expect(replaced).toContainText('Scouting report music (in place of the title music)')
    await replaced.getByRole('button', { name: 'Put back the original' }).click()
    await expect(replaced).toContainText('Title music')
    await expect(replaced.getByRole('button', { name: 'Put back the original' })).toHaveCount(0)
  })

  test("sets a team's organ songs, and downloads them", async ({ page }) => {
    await openRom(page)
    await team(page, 'Boston Bruins').click()
    const goal = page.getByLabel('Organ song: Home goal')
    await expect(goal).toHaveValue('0')
    // Random has nothing to play; a song does, and Play becomes Stop while it plays.
    const play = page.getByRole('button', { name: 'Play the song: Home goal' })
    await expect(play).toBeDisabled()
    await goal.selectOption({ label: '17. Brass Bonanza (HFD)' })
    await play.click()
    // While it plays: its name, where it is (which can be moved) and the volume, which this browser keeps.
    const position = page.getByLabel('Position in the song')
    await expect(page.locator('.song-controls')).toContainText('Playing 17. Brass Bonanza (HFD)')
    const length = Number(await position.getAttribute('max'))
    expect(length).toBeGreaterThan(5)
    await position.fill(String(Math.floor(length / 2)))
    await expect.poll(async () => Number(await position.inputValue())).toBeGreaterThanOrEqual(Math.floor(length / 2))
    await page.getByLabel('Volume').fill('30')
    expect(await page.evaluate(() => window.localStorage.getItem('nose4web.songVolume'))).toBe('0.3')
    await page.getByRole('button', { name: 'Stop the song: Home goal' }).click()
    await expect(play).toBeEnabled()
    await expect(page.locator('.song-controls')).toHaveCount(0)
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    expect(readRom(new Uint8Array(readFileSync(await download.path()))).teams[1].songs).toEqual([49, 50, 48, 0x40, 90, 49])
  })

  test('copies lines to another team', async ({ page }) => {
    await openRom(page)
    const lines = () => page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) })
    const lineRows = () => lines().locator('tbody tr')
    const values = (row: Locator) => row.locator('select').evaluateAll((selects) => selects.map((s) => (s as HTMLSelectElement).value))

    // Anaheim has the shorter roster, so its lines suit any team.
    const copied = [await values(lineRows().nth(0)), await values(lineRows().nth(1))]
    await tick(lineRows().nth(0))
    await tick(lineRows().nth(1))
    await lines().getByRole('button', { name: 'Copy selected' }).click()
    await expect(lines().getByText('Copied 2 lines.')).toBeVisible()

    await team(page, 'Boston Bruins').click()
    const untouched = await values(lineRows().nth(6))
    expect(await values(lineRows().nth(4))).not.toEqual(copied[0])
    await tick(lineRows().nth(4))
    await tick(lineRows().nth(5))
    await lines().getByRole('button', { name: 'Paste over selected' }).click()
    await expect(lines().getByText('Pasted.')).toBeVisible()
    expect([await values(lineRows().nth(4)), await values(lineRows().nth(5))]).toEqual(copied)
    expect(await values(lineRows().nth(6))).toEqual(untouched)

    // A line naming a player further down than a team's roster goes is refused.
    const last = String(await rows(page, 'Skaters').count() + await rows(page, 'Goalies').count())
    await lineRows().nth(4).locator('select').nth(1).selectOption(last)
    await lines().getByRole('button', { name: 'Copy selected' }).click()
    await team(page, 'Anaheim Mighty Ducks').click()
    const before = await values(lineRows().nth(2))
    await tick(lineRows().nth(2))
    await lines().getByRole('button', { name: 'Paste over selected' }).click()
    await expect(lines().getByText(`A copied line uses roster position ${last}, but this team has`)).toBeVisible()
    expect(await values(lineRows().nth(2))).toEqual(before)
  })

  test('pastes attributes only, repeats a copy over more rows, and refuses a goalie over a skater', async ({ page }) => {
    await openRom(page)
    const attributes = (row: Locator) =>
      row.locator('select.attribute').evaluateAll((selects) => selects.map((s) => (s as HTMLSelectElement).value))
    const paste = (name: string) => page.getByRole('button', { name }).first().click()

    await team(page, 'Boston Bruins').click()
    const source = rows(page, 'Skaters').first()
    const copiedName = await nameOf(source).inputValue()
    const copiedAttributes = await attributes(source)
    await tick(source)
    await page.getByRole('button', { name: 'Copy selected' }).first().click()
    await expect(page.getByText(`Copied ${copiedName}.`)).toBeVisible()

    await team(page, 'Anaheim Mighty Ducks').click()
    const skaters = rows(page, 'Skaters')
    const keptName = await nameOf(skaters.nth(3)).inputValue()
    await tick(skaters.nth(3))
    await paste('Paste attributes only')
    await expect(page.getByText('Pasted the attributes of 1 player.')).toBeVisible()
    await expect(nameOf(skaters.nth(3))).toHaveValue(keptName)
    expect(await attributes(skaters.nth(3))).toEqual(copiedAttributes)

    await tick(skaters.nth(5))
    await tick(skaters.nth(6))
    await paste('Paste over selected')
    await expect(page.getByText('Pasted 1 player, with their photo, repeating them to fill the rows.')).toBeVisible()
    for (const row of [3, 5, 6]) await expect(nameOf(skaters.nth(row))).toHaveValue(copiedName)

    // A skater cannot be pasted over a goalie.
    const goalie = rows(page, 'Goalies').first()
    const goalieName = await nameOf(goalie).inputValue()
    for (const row of [3, 5, 6]) await skaters.nth(row).locator('input[type=checkbox]').uncheck()
    await tick(goalie)
    await paste('Paste over selected')
    await expect(page.getByText('Goalies can only be pasted over goalies, and skaters over skaters.')).toBeVisible()
    await expect(nameOf(goalie)).toHaveValue(goalieName)
  })

  test('copies between teams when the browser refuses the system clipboard', async ({ page }) => {
    await page.addInitScript(() => {
      const refuse = () => Promise.reject(new Error('denied'))
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: refuse, readText: refuse } })
    })
    await openRom(page)
    await team(page, 'Boston Bruins').click()
    const source = rows(page, 'Skaters').first()
    const copiedName = await nameOf(source).inputValue()
    await tick(source)
    await page.getByRole('button', { name: 'Copy selected' }).first().click()
    await team(page, 'Anaheim Mighty Ducks').click()
    const target = rows(page, 'Skaters').nth(2)
    await tick(target)
    await page.getByRole('button', { name: 'Paste over selected' }).first().click()
    await expect(nameOf(target)).toHaveValue(copiedName)
  })

  test('quick edit keys change ratings and jersey numbers, respect limits, and stay out of the way of typing', async ({ page }) => {
    await openRom(page)
    const row = rows(page, 'Skaters').first()
    const other = rows(page, 'Skaters').nth(1)
    const agility = (r: Locator) => r.locator('select.attribute[aria-label^="Agility of "]')
    const jersey = row.locator('input.num').first()
    const before = Number(await agility(row).inputValue())
    const otherBefore = await agility(other).inputValue()

    // Off, the keys do nothing.
    await tick(row)
    await page.keyboard.press('Digit1')
    await expect(agility(row)).toHaveValue(String(before))

    await moreRosterTools(page)
    await page.getByLabel('Quick edit keys').check()
    await page.getByLabel('Quick edit keys').blur()
    const number = Number(await jersey.inputValue())
    await page.keyboard.press('NumpadAdd')
    await expect(jersey).toHaveValue(String(number + 1))
    await page.keyboard.press('NumpadSubtract')
    await page.keyboard.press('NumpadSubtract')
    await expect(jersey).toHaveValue(String(number - 1))
    // The key 1 raises the game's second attribute, wherever its column is shown; with Shift it lowers it.
    await page.keyboard.press('Digit1')
    await expect(agility(row)).toHaveValue(String(before + 1))
    await page.keyboard.press('Shift+Digit1')
    await page.keyboard.press('Shift+Digit1')
    await expect(agility(row)).toHaveValue(String(before - 1))
    await page.keyboard.press('Digit1')
    await expect(agility(row)).toHaveValue(String(before))

    // Typing a digit into a name is typing, not a quick edit.
    await nameOf(row).click()
    await page.keyboard.press('End')
    await page.keyboard.press('Digit1')
    await expect(nameOf(row)).toHaveValue(/1$/)
    await expect(agility(row)).toHaveValue(String(before))
    await page.keyboard.press('Backspace')
    await nameOf(row).blur()

    // A rating stops at the top of its range however often the key is pressed.
    for (let i = 0; i < 20; i++) await page.keyboard.press('Digit1')
    const top = await agility(row).locator('option').last().getAttribute('value')
    await expect(agility(row)).toHaveValue(top!)
    // Players that are not ticked are untouched.
    await expect(agility(other)).toHaveValue(otherBefore)
  })

  test('picks colours with the colour box, from an image, and from the screen', async ({ page }) => {
    // The screen picker shows the operating system's own magnifier, which a
    // test cannot click; this stands in for the user choosing pure green.
    await page.addInitScript(() => {
      ;(window as unknown as { EyeDropper: unknown }).EyeDropper = class {
        open = () => Promise.resolve({ sRGBHex: '#00ff00' })
      }
    })
    await openRom(page)
    const home = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Home colours' }) })
    const word = home.locator('.color-controls span.note').first()
    const swatches = home.locator('button.swatch')

    await swatches.nth(3).click()
    await home.locator('input[type=color]').fill('#ff00ff')
    await expect(word).toHaveText(/0E0E/i)
    // A colour the console cannot show exactly snaps to the nearest it can.
    await home.locator('input[type=color]').fill('#804020')
    const snapped = nearestColorWord('#804020').toString(16).padStart(4, '0')
    expect(snapped).toBe('0248')
    await expect(word).toHaveText(new RegExp(`^${snapped}$`, 'i'))
    await expect(swatches.nth(3)).toHaveAttribute('title', new RegExp(snapped, 'i'))

    await swatches.nth(4).click()
    await home.getByRole('button', { name: 'Pick from screen' }).click()
    await expect(word).toHaveText(/00E0/i)

    // An image that is red on the left and blue on the right.
    const png = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 200
      canvas.height = 100
      const context = canvas.getContext('2d')!
      context.fillStyle = '#ff0000'
      context.fillRect(0, 0, 100, 100)
      context.fillStyle = '#0000ff'
      context.fillRect(100, 0, 100, 100)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    await home.locator('input[type=file]').setInputFiles({ name: 'two.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
    const image = home.locator('canvas.pick-image')
    await expect(image).toBeVisible()
    await expect.poll(() => image.evaluate((c: HTMLCanvasElement) => c.width)).toBe(200)
    const box = (await image.boundingBox())!
    await swatches.nth(5).click()
    await image.click({ position: { x: box.width * 0.25, y: box.height / 2 } })
    await expect(word).toHaveText(/000E/i)
    await swatches.nth(6).click()
    await image.click({ position: { x: box.width * 0.75, y: box.height / 2 } })
    await expect(word).toHaveText(/0E00/i)
    // Earlier picks stayed where they were put.
    await expect(swatches.nth(4)).toHaveAttribute('title', /00E0/i)
    await expect(swatches.nth(5)).toHaveAttribute('title', /000E/i)
    await home.getByRole('button', { name: 'Close image' }).click()
    await expect(image).toHaveCount(0)
  })

  test('resets one part of a team, then the whole team, leaving other teams alone', async ({ page }) => {
    await openRom(page)
    const reset = (what: string) => page.getByRole('button', { name: `Reset ${what}`, exact: true })
    const location = page.locator('.fields input').first()
    const firstName = nameOf(rows(page, 'Skaters').first())
    const home = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Home colours' }) })
    const word = home.locator('.color-controls span.note').first()

    // Another team's edit, which no reset here may touch.
    await team(page, 'Boston Bruins').click()
    await firstName.fill('Left Alone')
    await team(page, 'Anaheim Mighty Ducks').click()
    await moreRosterTools(page)

    for (const what of ['whole team', 'names', 'roster', 'lines', 'home colours', 'away colours']) await expect(reset(what)).toBeDisabled()
    const openedLocation = await location.inputValue()
    const openedName = await firstName.inputValue()
    const openedWord = await word.textContent()

    await location.fill('Somewhere')
    await firstName.fill('New Player')
    await home.locator('input[type=range]').first().fill('7')
    await expect(reset('names')).toBeEnabled()
    await expect(reset('lines')).toBeDisabled()

    await reset('roster').click()
    await expect(firstName).toHaveValue(openedName)
    await expect(location).toHaveValue('Somewhere')
    await expect(reset('roster')).toBeDisabled()
    // A reset can be undone like any other edit.
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(firstName).toHaveValue('New Player')

    await reset('whole team').click()
    await expect(firstName).toHaveValue(openedName)
    await expect(location).toHaveValue(openedLocation)
    await expect(word).toHaveText(openedWord!)
    await expect(reset('whole team')).toBeDisabled()

    await team(page, 'Boston Bruins').click()
    await expect(firstName).toHaveValue('Left Alone')
    await expect(reset('whole team')).toBeEnabled()

    // Settings reset a section at a time.
    await entry(page, 'Game settings').click()
    await expect(reset('playoff draws')).toBeDisabled()
    const draws = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Playoff draws' }) })
    const firstDraw = draws.locator('tbody tr').first().locator('select').first()
    const openedDraw = await firstDraw.inputValue()
    await firstDraw.selectOption({ index: openedDraw === '5' ? 6 : 5 })
    await expect(reset('clock settings')).toBeDisabled()
    await reset('playoff draws').click()
    await expect(firstDraw).toHaveValue(openedDraw)
  })

  test('finds a player anywhere and compares the teams', async ({ page }) => {
    await openRom(page)
    await entry(page, 'League').click()
    await page.getByLabel('Player name to find').fill('gretzky')
    await expect(page.getByText(/^\d+ players? found\.$/)).toBeVisible()
    const found = page.locator('main table').first().locator('tbody tr')
    await expect(found.first()).toContainText('Wayne Gretzky')
    await expect(found.first()).toContainText('Los Angeles Kings')
    // A skater found can be moved to another team from here.
    await expect(found.first().getByLabel('Move Wayne Gretzky to')).toBeVisible()
    // Edmonton has 15 forwards, the most a team can: it asks first, and Cancel moves nobody.
    let asked = ''
    page.once('dialog', (dialog) => {
      asked = dialog.message()
      void dialog.dismiss()
    })
    await found.first().getByLabel('Move Wayne Gretzky to').selectOption({ label: 'Edmonton Oilers' })
    await expect(page.getByText('Nobody was moved.')).toBeVisible()
    expect(asked).toContain('Edmonton Oilers would have 15 forwards, the most a team can: Wayne Gretzky would play defence there.')
    await expect(found.first()).toContainText('Los Angeles Kings')
    page.once('dialog', (dialog) => void dialog.accept())
    await found.first().getByLabel('Move Wayne Gretzky to').selectOption({ label: 'Edmonton Oilers' })
    await expect(page.getByText('Wayne Gretzky moved from Los Angeles Kings to Edmonton Oilers, after its last defenceman, as it already has the most forwards a team can have. Undo takes it back.')).toBeVisible()
    await expect(found.first()).toContainText('Edmonton Oilers')
    await page.getByRole('button', { name: 'Undo' }).click()
    // Anaheim has room, so nothing is asked.
    await found.first().getByLabel('Move Wayne Gretzky to').selectOption({ label: 'Anaheim Mighty Ducks' })
    await expect(page.getByText('Wayne Gretzky moved from Los Angeles Kings to Anaheim Mighty Ducks, after its last forward. Undo takes it back.')).toBeVisible()
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(found.first()).toContainText('Los Angeles Kings')

    // Or ticked and copied from here, to paste on a team's page.
    await expect(page.getByRole('button', { name: 'Copy 0 ticked players' })).toBeDisabled()
    await found.first().getByLabel('Copy Wayne Gretzky').check()
    await page.getByRole('button', { name: 'Copy the ticked player' }).click()
    await expect(page.getByText(/^Copied Wayne Gretzky\. On a team's page/)).toBeVisible()
    await team(page, 'Anaheim Mighty Ducks').click()
    const skaters = rows(page, 'Skaters')
    const kept = await nameOf(skaters.nth(3)).inputValue()
    await tick(skaters.nth(3))
    await page.getByRole('button', { name: 'Paste attributes only' }).first().click()
    await expect(page.getByText('Pasted the attributes of 1 player.')).toBeVisible()
    await expect(nameOf(skaters.nth(3))).toHaveValue(kept)
    await page.getByRole('button', { name: 'Undo' }).click()
    await entry(page, 'League').click()
    await page.getByLabel('Player name to find').fill('gretzky')

    const table = leagueTable(page)
    await expect(table.locator('tbody tr')).toHaveCount(28)
    await expect(table.locator('tfoot')).toContainText('League average')
    // Team, Overall, Strength, then First line.
    const firstLine = () => table.locator('tbody tr td:nth-child(4)').evaluateAll((cells) => cells.map((c) => Number(c.textContent)))
    const highFirst = (values: number[]) => values.every((v, i) => i === 0 || values[i - 1] >= v)
    await table.getByRole('button', { name: /^First line/ }).click()
    await expect.poll(async () => highFirst(await firstLine())).toBe(true)
    const down = await firstLine()
    expect(down[0]).toBeGreaterThan(down[27])
    await table.getByRole('button', { name: /^First line/ }).click()
    await expect.poll(firstLine).toEqual([...down].reverse())
    await shoot(page, { path: 'test-results/shots/league.png', fullPage: true })

    // Every line, for leagues with line changes, sorts like the rest and says what makes it up.
    await expect(table.getByRole('button', { name: /^PK2/ })).toHaveCount(0)
    await page.getByLabel(/Show every line/).check()
    for (const label of ['Sc1', 'Sc2', 'Chk', 'PP1', 'PP2', 'PK1', 'PK2']) await expect(table.getByRole('button', { name: new RegExp(`^${label}`) })).toBeVisible()
    await table.getByRole('button', { name: /^Sc2/ }).click()
    await expect.poll(async () => highFirst(await table.locator('tbody tr td:nth-child(6)').evaluateAll((cells) => cells.map((c) => Number(c.textContent))))).toBe(true)
    await expect(table.locator('tbody tr td:nth-child(6)').first()).toHaveAttribute('title', /^Forwards \d+\.\d, defence \d+\.\d$/)
    await shoot(page, { path: 'test-results/shots/league_lines.png', fullPage: true })

    await found.first().getByRole('button', { name: 'Los Angeles Kings' }).click()
    await expect(page.locator('input.name[value="Wayne Gretzky"]')).toHaveCount(1)
  })

  test('previews and applies a bulk change, and undoes it in one step', async ({ page }) => {
    await openRom(page)
    const speeds = async () => {
      const all: string[] = []
      for (const row of await rows(page, 'Skaters').all()) all.push(await row.locator('select.attribute').nth(2).inputValue())
      return all
    }
    const before = await speeds()

    await entry(page, 'Bulk changes').click()
    const main = page.locator('main')
    await main.getByLabel('Attribute to change').selectOption({ label: 'Speed' })
    await main.getByLabel('Teams to change').selectOption({ label: 'Anaheim Mighty Ducks' })
    const movable = before.filter((v) => Number(v) < 6).length
    await expect(main.getByRole('button', { name: `Apply to ${movable} players` })).toBeVisible()
    await expect(main.locator('table').first().locator('tbody tr')).toHaveCount(movable)
    await shoot(page, { path: 'test-results/shots/bulk.png', fullPage: true })

    // Narrowing to forwards shows fewer; a cap nobody is above shows none.
    await main.getByLabel('Players to change').selectOption({ label: 'Forwards' })
    await expect.poll(() => main.locator('table').first().locator('tbody tr').count()).toBeLessThan(movable)
    await main.getByLabel('Players to change').selectOption({ label: 'All skaters' })
    await main.getByLabel('Kind of change').selectOption({ label: 'Cap at (lower anyone above)' })
    await main.getByLabel('Value to use').selectOption({ index: 6 })
    await expect(main.getByText('Nobody would change.')).toBeVisible()
    await expect(main.getByRole('button', { name: 'Apply to 0 players' })).toBeDisabled()

    await main.getByLabel('Kind of change').selectOption({ label: 'Raise by' })
    await main.getByRole('button', { name: `Apply to ${movable} players` }).click()
    await expect(main.getByText(`Changed ${movable} players.`)).toBeVisible()
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect.poll(speeds).toEqual(before.map((v) => String(Math.min(6, Number(v) + 1))))
    await team(page, 'Boston Bruins').click()
    await page.getByRole('button', { name: 'Undo' }).click()
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect.poll(speeds).toEqual(before)
  })

  test('imports a team from another ROM', async ({ page }) => {
    await openRom(page)
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    await entry(page, 'Import a team').click()
    const main = page.locator('main')
    await main.locator('input[type=file]').setInputFiles(romPath)
    await expect(main.getByText('NHL 94, 28 teams.')).toBeVisible()
    await main.getByLabel('Team to take').selectOption({ label: 'Montreal Canadiens' })
    await expect(main.getByLabel('Team to replace')).toHaveValue('11') // the same team here
    await main.getByLabel('Team to replace').selectOption({ label: 'Anaheim Mighty Ducks' })
    await main.getByLabel('Logos, banners and banner colours').uncheck()
    await main.getByLabel('Names').uncheck()
    await main.getByRole('button', { name: 'Import Montreal Canadiens over Anaheim Mighty Ducks' }).click()
    await expect(main.getByText(/Roster and lines brought in: \d+ players\./)).toBeVisible()
    await expect(main.getByText('Home and away colours brought in.')).toBeVisible()

    // Anaheim keeps its name and has Montreal's players.
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('Patrick Roy')
    await expect(page.locator('.fields input').first()).toHaveValue('Anaheim')
    await expect(entry(page, 'Check ROM')).toHaveText('Check ROM')

    // With pictures too, each is reported, and the ROM still downloads.
    await entry(page, 'Import a team').click()
    await main.locator('input[type=file]').setInputFiles(romPath)
    await main.getByLabel('Team to take').selectOption({ label: 'Montreal Canadiens' })
    await main.getByLabel('Team to replace').selectOption({ label: 'Boston Bruins' })
    await main.getByRole('button', { name: 'Import Montreal Canadiens over Boston Bruins' }).click()
    await expect(main.getByText('Centre ice logo brought in.')).toBeVisible()
    await expect(main.getByText(/^In-game banner (brought in\.|left alone:)/)).toBeVisible()
    await shoot(page, { path: 'test-results/shots/import.png', fullPage: true })
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    expect(download.suggestedFilename()).toBe('nhl94_edited.bin')
  })

  test('brings logos and colours in for every team at once, matched by name', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Import a team').click()
    const main = page.locator('main')
    // Another ROM: the original game with Boston and Buffalo in each other's places, and two teams' colours changed.
    const stock = readRom(new Uint8Array(readFileSync(romPath)))
    const [boston, buffalo, calgary] = [1, 2, 3]
    const changed = (t: number) => ({ ...stock.teams[t], palette: stock.teams[t].palette.map((word, i) => (i === 4 ? word ^ 0x0e0 : word)) })
    const teams = stock.teams.slice()
    teams[boston] = changed(buffalo)
    teams[buffalo] = stock.teams[boston]
    teams[calgary] = changed(calgary)
    await main.locator('input[type=file]').setInputFiles({ name: 'other.bin', mimeType: 'application/octet-stream', buffer: Buffer.from(buildRom({ ...stock, teams })) })
    await expect(main.getByRole('button', { name: 'Bring in for 28 teams' })).toBeVisible()
    await main.locator('ul.many-teams').getByLabel('Calgary Flames').uncheck()
    await main.getByRole('button', { name: 'Bring in for 27 teams' }).click()
    await expect(main.getByText('Home and away colours brought in (all 27 teams).')).toBeVisible()
    await expect(main.getByRole('button', { name: 'Bring in for 27 teams' })).toBeEnabled()
    // Each team has the colours of the team with its name; the one left out keeps its own.
    const rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    expect(rom.teams[boston].palette).toEqual(stock.teams[boston].palette)
    expect(rom.teams[buffalo].palette).toEqual(changed(buffalo).palette)
    expect(rom.teams[calgary].palette).toEqual(stock.teams[calgary].palette)
  })

  test('links every page to its part of Help and the walkthroughs', async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    // Each page but Help, the walkthroughs, the FAQ and the Features list.
    const names = (await pageEntries(page).allTextContents()).filter((name) => !['Help', 'Walkthroughs', 'FAQ', 'Features list'].includes(name))
    expect(names).toHaveLength(18)
    for (const name of names) {
      await page.locator('nav').getByRole('button', { name, exact: true }).click()
      const link = main.locator('.page-help a').first()
      const id = await link.getAttribute('href')
      await link.click()
      await expect(main.locator(id!), name).toBeInViewport()
    }
    // What was chosen on Real NHL season is still there after reading its walkthrough.
    await entry(page, 'Real NHL season').click()
    await main.getByLabel('Season', { exact: true }).selectOption('19871988')
    await expect(main.getByRole('button', { name: 'Bring in 21 teams from 1987-88' })).toBeVisible()
    await main.getByLabel('Season team for Boston Bruins').selectOption({ label: 'Keep as it is' })
    await shoot(page, { path: 'test-results/shots/page-help.png' })
    await main.getByRole('link', { name: 'A bigger job: a ROM of a real NHL season (1987-88)' }).click()
    await expect(main.getByRole('heading', { name: 'A bigger job: a ROM of a real NHL season (1987-88)' })).toBeInViewport()
    await entry(page, 'Real NHL season').click()
    await expect(main.getByLabel('Season', { exact: true })).toHaveValue('19871988')
    await expect(main.getByRole('button', { name: 'Bring in 20 teams from 1987-88' })).toBeVisible()
  })

  test('fills the teams from a real NHL season', async ({ page }) => {
    await openRom(page)
    // Dallas's goalie as the ROM has them, to see each Undo put them back.
    await team(page, 'Dallas Stars').click()
    const dallasGoalie = await nameOf(rows(page, 'Goalies').first()).inputValue()
    await entry(page, 'Real NHL season').click()
    const main = page.locator('main')
    // The season the original game was rated from comes first; each team goes to its franchise's place.
    await expect(main.getByLabel('Season', { exact: true })).toHaveValue('19921993')
    await expect(main.getByLabel('Season team for Dallas Stars').locator('option:checked')).toHaveText('Minnesota North Stars')
    await expect(main.getByLabel('Season team for Anaheim Mighty Ducks').locator('option:checked')).toHaveText('Keep as it is')
    await main.getByLabel('Season team to show').selectOption({ label: 'Pittsburgh Penguins' })
    await expect(main.locator('table.season-players')).toContainText('Mario Lemieux')
    await main.getByRole('button', { name: 'Bring in 24 teams from 1992-93' }).click()
    await expect(main.getByText('24 teams from 1992-93 brought in.')).toBeVisible()
    await shoot(page, { path: 'test-results/shots/real-season.png', fullPage: true })

    // The Stars are the North Stars again, with that season's players; the ROM still downloads.
    await team(page, 'Minnesota North Stars').click()
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('Jon Casey')
    await team(page, 'Pittsburgh Penguins').click()
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('Tom Barrasso')
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    expect(download.suggestedFilename()).toBe('nhl94_edited.bin')

    // Undo takes it all back; another season places its teams by franchise too.
    await page.getByRole('button', { name: 'Undo' }).click()
    await team(page, 'Dallas Stars').click()
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue(dallasGoalie)
    await entry(page, 'Real NHL season').click()
    await main.getByLabel('Season', { exact: true }).selectOption('19791980')
    await expect(main.getByLabel('Season team for Calgary Flames').locator('option:checked')).toHaveText('Atlanta Flames')

    // The All-Star teams, if asked for, with that season's best of each conference.
    await main.getByLabel("Fill the All-Star teams with that season's best players of each conference").check()
    await main.getByRole('button', { name: 'Bring in 21 teams from 1979-80' }).click()
    await expect(main.getByText(/^The All-Star teams have the best players of 1979-80 by conference/)).toBeVisible()
    // The menu offering only them, the All-Stars after them, and the later teams after those.
    await main.getByRole('button', { name: 'Offer only the 21 teams of 1979-80 in the menu' }).click()
    await expect(main.getByText('The menu now offers the 21 teams of 1979-80 and the All-Star teams, and the playoff draws are made of them. The other teams are after them in the ROM.')).toBeVisible()
    await expect(main.getByRole('button', { name: 'The menu offers only the teams of 1979-80' })).toBeDisabled()
    await entry(page, 'Game settings').click()
    await expect(page.getByLabel('Teams in the menu')).toHaveValue('23')
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.getByLabel('Teams in the menu')).toHaveValue('28')
    await page.getByRole('button', { name: 'Undo' }).click()
    await team(page, 'Dallas Stars').click()
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue(dallasGoalie)
    await entry(page, 'Real NHL season').click()

    // Or the ROM's own players re-rated by name, the teams as they are.
    await main.getByLabel('Season', { exact: true }).selectOption('19921993')
    await expect(main.getByLabel('Traded players go to')).toHaveValue('most')
    await main.getByRole('button', { name: /^Re-rate \d{3} players found in 1992-93$/ }).click()
    await expect(main.getByText(/^\d{3} players re-rated from 1992-93\.$/)).toBeVisible()

    // That season's rules: the original game already plays 1992-93's; 2015-16's are a shootout and 3 on 3.
    await expect(main.getByRole('button', { name: "Nothing to change: this ROM plays 1992-93's rules" })).toBeDisabled()
    await main.getByLabel('Season', { exact: true }).selectOption('20152016')
    await main.getByRole('button', { name: "Set the rules to 2015-16's" }).click()
    await expect(main.getByText("The rules are now 2015-16's.")).toBeVisible()
    await entry(page, 'Hacks').click()
    await expect(main.getByLabel('Tied regular-season games')).toHaveValue('shootout')
    await expect(main.getByLabel('3 on 3 or 4 on 4 overtime')).toHaveValue('season')
  })

  test('writes a change report for the league', async ({ page }) => {
    await openRom(page)
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    await team(page, 'Boston Bruins').click()
    const moved = await nameOf(rows(page, 'Skaters').first()).inputValue()
    await tick(rows(page, 'Skaters').first())
    await page.getByLabel('Team to move players to').selectOption({ label: 'Anaheim Mighty Ducks' })
    await page.getByRole('button', { name: 'Move selected to' }).click()
    await page.locator('input.rom-name').fill('Season_10')

    await entry(page, 'Compare ROMs').click()
    const main = page.locator('main')
    await main.locator('input[type=file]').setInputFiles(romPath)
    await expect(main.getByText('Changed teams (1)')).toBeVisible()
    await expect(main.getByText(new RegExp(`^${moved}: Boston Bruins to Anaheim Mighty Ducks \\(overall \\d+\\)$`))).toBeVisible()

    const report = await downloadFrom(page, main.getByRole('button', { name: 'Download report' }))
    expect(report.suggestedFilename()).toBe('Season_10_changes.txt')
    const text = readFileSync(await report.path(), 'utf8')
    expect(text).toContain('Changes from nhl94 to Season_10')
    expect(text).toContain('1 player changed teams, 0 new players, 0 players gone, 0 overall ratings changed.')
    expect(text).toContain(`${moved}: Boston Bruins to Anaheim Mighty Ducks`)

    await main.getByRole('button', { name: 'Copy report' }).click()
    await expect(main.getByText('Copied.')).toBeVisible()
    // Windows hands the clipboard's line ends back in its own style.
    const copied = await page.evaluate(() => navigator.clipboard.readText())
    expect(copied.replace(/\r\n/g, '\n')).toBe(text)
  })

  test('handles a ROM that puts fewer skaters on the ice', async ({ page }) => {
    // A stand-in for the 3 on 3 hacks: the original game with the left
    // defence and right wing emptied on every line of every team.
    const stock = readRom(new Uint8Array(readFileSync(romPath)))
    const teams = stock.teams.map((t) => ({ ...t, lines: t.lines.map((line) => line.map((v, slot) => (slot === 1 || slot === 5 ? 0 : v))) }))
    const rom = Buffer.from(buildRom({ ...stock, teams }))

    await page.goto('/')
    await romPicker(page).setInputFiles({ name: 'three_on_three.bin', mimeType: 'application/octet-stream', buffer: rom })
    await expect(teamList(page).locator('option')).toHaveCount(28)
  await expect(pageEntries(page)).toHaveCount(22)
    // Nothing for the checker to complain about.
    await expect(entry(page, /Check ROM/)).toHaveText('Check ROM')

    const lines = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) })
    await expect(lines.getByText('This ROM puts fewer skaters on the ice')).toBeVisible()
    await expect(page.locator('p.notice')).toContainText('keep a copy of the file you opened')
    const first = lines.locator('tbody tr').first().locator('select')
    await expect(first.nth(1).locator('option:checked')).toHaveText('Empty')
    await expect(first.nth(5).locator('option:checked')).toHaveText('Empty')
    await expect(first.nth(4).locator('option:checked')).not.toHaveText('Empty')
    await expect(lines.getByText('Invalid')).toHaveCount(0)
    // Only the first line is played, so the penalty-kill lines' RW is not marked.
    await expect(page.locator('select.hidden-slot')).toHaveCount(0)
    // A position the ROM uses cannot be emptied; one it leaves empty can be filled and emptied again.
    await expect(first.nth(4).locator('option', { hasText: 'Empty' })).toHaveCount(0)
    // A defenceman not at RD already, which would move them.
    const rd = await first.nth(2).inputValue()
    const free = await first.nth(1).locator('option').evaluateAll((options, taken) => options.map((o) => (o as HTMLOptionElement).value).filter((v) => v !== '0' && v !== taken), rd)
    await first.nth(1).selectOption(free[0])
    await expect(first.nth(1).locator('option:checked')).not.toHaveText('Empty')
    await first.nth(1).selectOption({ label: 'Empty' })
    await shoot(page, { path: 'test-results/shots/fewer-skaters.png', fullPage: true })

    await entry(page, 'League').click()
    await expect(leagueTable(page).locator('tbody tr')).toHaveCount(28)
    await expect(leagueTable(page).locator('tbody tr td:nth-child(3)').first()).not.toHaveText('–')

    // The download opens again with the empty positions as they were.
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const again = readRom(new Uint8Array(readFileSync(await download.path())))
    expect(again.teams.map((t) => t.lines)).toEqual(teams.map((t) => t.lines))
  })

  test('exports every picture as a zip and imports a changed set', async ({ page }) => {
    await openRom(page)
    await page.locator('input.rom-name').fill('Season_10')
    await entry(page, 'Picture files').click()
    const main = page.locator('main')

    await expect(main.getByText('309 pictures in Season_10_pictures.zip')).toBeVisible()
    const download = await downloadFrom(page, main.getByRole('button', { name: 'Export all pictures' }))
    expect(download.suggestedFilename()).toBe('Season_10_pictures.zip')
    const zip = new Uint8Array(readFileSync(await download.path()))
    const files = await readZip(zip)
    // Four pictures for each of 28 teams, less the centre-ice logo the two All Stars teams share,
    // 191 player photos in a folder for each team, and the 7 whole screens.
    expect(files).toHaveLength(28 * 4 - 1 + 191 + 7)
    expect(files.filter((f) => f.name.startsWith('screens/')).map((f) => f.name)).toEqual(['screens/title_screen.png', 'screens/main_menu_background.png', 'screens/stanley_cup_background.png', 'screens/stanley_cup.png', 'screens/rink.png', 'screens/rink_reverse.png', 'screens/side_on_scoreboard.png'])
    expect(files.filter((f) => f.name.startsWith('photos/02_Boston_Bruins/'))).toHaveLength(6)
    expect(files.map((f) => f.name)).toContain('02_Boston_Bruins_menu_logo.png')
    for (const file of files) expect([...file.data.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])

    // Brought straight back in, nothing changes.
    const picker = main.locator('input[type=file]')
    await picker.setInputFiles({ name: 'Season_10_pictures.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) })
    await expect(main.getByText('Replaced 0 pictures. 309 files matched what was there already.')).toBeVisible()
    await expect(page.getByText('Not downloaded yet')).toHaveCount(0)

    // A set with one logo painted red, in a folder, with a stray file beside it.
    const red = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 48
      const context = canvas.getContext('2d')!
      context.fillStyle = '#ff0000'
      context.fillRect(0, 0, 48, 48)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    const changed = createZip([
      ...files.map((f) => ({ name: `pictures/${f.name}`, data: f.name === '02_Boston_Bruins_menu_logo.png' ? new Uint8Array(Buffer.from(red, 'base64')) : f.data })),
      { name: 'pictures/readme.txt', data: new Uint8Array([104, 105]) },
    ])
    await picker.setInputFiles({ name: 'edited.zip', mimeType: 'application/zip', buffer: Buffer.from(changed) })
    await expect(main.getByText('Replaced 1 picture. 308 files matched what was there already. 1 file could not be used.')).toBeVisible()
    await expect(main.getByText('pictures/readme.txt: not a PNG file, so it was left out.')).toBeVisible()
    await expect(main.getByText('Boston Bruins: Menu logo')).toBeVisible()
    await shoot(page, { path: 'test-results/shots/picture-files.png', fullPage: true })

    // Loose PNG files work as well as a zip.
    await picker.setInputFiles([
      { name: '03_whatever_menu_logo.png', mimeType: 'image/png', buffer: Buffer.from(red, 'base64') },
      { name: 'not_named_properly.png', mimeType: 'image/png', buffer: Buffer.from(red, 'base64') },
    ])
    await expect(main.getByText('Replaced 1 picture. 0 files matched what was there already. 1 file could not be used.')).toBeVisible()
    await expect(main.getByText('Buffalo Sabres: Menu logo')).toBeVisible()

    await team(page, 'Boston Bruins').click()
    const logo = page.locator('.picture').filter({ hasText: 'Menu logo' })
    await expect(logo.getByRole('button', { name: 'Reset picture' })).toBeEnabled()
    // The downloaded ROM holds the red logo: every pixel one colour, and that colour red.
    const rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    expect(rom.graphicsSupported).toBe(true)
    const boston = rom.teams.findIndex((t) => t.names.includes('Boston'))
    const decoded = menuLogo(rom, boston)
    expect([decoded.width, decoded.height]).toEqual([48, 48])
    expect(new Set(decoded.pixels).size).toBe(1)
    expect(colorRgb(menuLogoPalette(rom, boston)[decoded.pixels[0]])).toEqual([255, 0, 0])
  })

  test('shows banner colours as the in-game banners draw them and gives them a missing one', async ({ page }) => {
    await openRom(page)
    await team(page, 'San Jose Sharks').click()
    const stripes = page.locator('.palette-editor').filter({ has: page.locator('button[title^="Top stripe"]') })
    const tool = page.locator('.game-banner-colours')
    await stripes.locator('button[title^="Bottom stripe"]').click()
    await stripes.locator('input[type=color]').fill('#000000')
    await stripes.locator('button[title^="Top stripe"]').click()
    await stripes.locator('input[type=color]').fill('#00aaaa') // a teal, $0AA0
    const far = tool.getByText('In the game this shows as grey: the in-game banners share 16 colours with the crowd, and none is close to this one.')
    await expect(far).toHaveCount(1) // the top stripe; black is in the game's colours
    const replaces = /Replaces the in-game colour\s+\(dark green, arena colour B\), which also changes it in the crowd and on the in-game banners of New Jersey Devils\./
    await expect(tool.getByText(replaces)).toBeVisible()
    await expect(tool.getByText('The in-game banner with it:')).toBeVisible()
    await shoot(tool, { path: 'test-results/shots/game-banner-colours.png' })

    await tool.getByRole('button', { name: 'Use this colour in the game too' }).click()
    await expect(far).toHaveCount(0)
    await expect(tool.getByRole('button', { name: 'Use this colour in the game too' })).toHaveCount(0)
    const rom = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const bytes = new Uint8Array(readFileSync(await rom.path()))
    expect((bytes[0x5995a] << 8) | bytes[0x5995b]).toBe(0x0aa0) // arena colour B

    // The arena colours are on the Rink colours page, and Undo takes the change back.
    await tool.getByRole('button', { name: 'Rink colours' }).click()
    await expect(page.locator('button[title="Arena colour B (0AA0)"]')).toBeVisible()
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(page.locator('button[title="Arena colour B (0020)"]')).toBeVisible()
  })

  test('letters a banner and gives another team the colours and pictures', async ({ page }) => {
    await openRom(page)
    await team(page, 'Boston Bruins').click()
    const text = page.getByLabel('Banner text')
    await expect(text).toHaveValue('Boston') // what the game's own banner reads
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Banner lettering' }) })

    await text.fill('Montreal Canadiens Hockey Club')
    await expect(section.getByText(/pixels too wide for a banner/)).toBeVisible()
    await expect(section.getByRole('button', { name: 'Use for the menu banner' })).toBeDisabled()
    await text.fill('Bruins ~')
    await expect(section.getByText('There is no lettering for ~, so it is left out.')).toBeVisible()
    await text.fill('Bruins')
    // Lettered on both banners. On the packed ROM the new lettering may not have room: then the pictures are
    // given more room and it is tried again. Either way both banners end up lettered.
    await section.getByRole('button', { name: 'Use for all 2' }).click()
    const done = section.getByText('Lettered the menu banner and the in-game banner "BRUINS".')
    const noRoom = section.getByText(/banners share room for a set number of different squares/)
    await expect(done.or(noRoom)).toBeVisible()
    if (await noRoom.isVisible()) {
      await page.getByRole('button', { name: /Give logos and banners more room/ }).click()
      await section.getByRole('button', { name: 'Use for all 2' }).click()
    }
    await expect(section.getByText('Lettered the menu banner and the in-game banner "BRUINS".')).toBeVisible()
    for (const title of ['Menu banner', 'In-game banner']) {
      await expect(page.locator('.picture').filter({ hasText: title }).getByRole('button', { name: 'Reset picture' })).toBeEnabled()
    }
    await shoot(section, { path: 'test-results/shots/lettering.png' })

    // Copy Boston's colours and pictures over Anaheim's.
    const home = () => page.locator('section').filter({ has: page.getByRole('heading', { name: 'Home colours' }) })
    const swatches = () => home().locator('button.swatch').evaluateAll((buttons) => buttons.map((b) => b.getAttribute('title')))
    const bostonColours = await swatches()
    await page.getByLabel('Team to copy colours and pictures to').selectOption({ label: 'Anaheim Mighty Ducks' })
    await page.getByRole('button', { name: 'Copy from Boston Bruins to' }).click()
    await expect(page.getByText('Home and away colours copied.')).toBeVisible()
    await expect(page.getByText('Menu banner copied.')).toBeVisible()

    await team(page, 'Anaheim Mighty Ducks').click()
    await expect.poll(swatches).toEqual(bostonColours)
    await expect(nameOf(rows(page, 'Goalies').first())).toHaveValue('Guy Hebert') // the roster is its own
    await expect(page.locator('.picture').filter({ hasText: 'Menu logo' }).getByRole('button', { name: 'Reset picture' })).toBeEnabled()
    await page.getByRole('button', { name: 'Reset whole team' }).click()
    await expect.poll(swatches).not.toEqual(bostonColours)

    // Another team's banners for this one, with their stripe colours.
    await page.getByLabel('Team whose banners to use').selectOption({ label: 'Detroit Red Wings' })
    await page.getByRole('button', { name: 'Use the banners of' }).click()
    await expect(page.getByText(/^Anaheim Mighty Ducks now has Detroit Red Wings's .*banner.*, and its banner colours\. Undo takes it back\.$/)).toBeVisible()
    await expect(page.locator('.picture').filter({ hasText: 'Menu banner' }).getByRole('button', { name: 'Reset picture' })).toBeEnabled()
  })

  test('previews and makes a trade, and holds a released player as a free agent', async ({ page }) => {
    await openRom(page)
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    await team(page, 'Boston Bruins').click()
    const bruin = await nameOf(rows(page, 'Skaters').first()).inputValue()
    await team(page, 'Anaheim Mighty Ducks').click()
    const duck = await nameOf(rows(page, 'Skaters').nth(3)).inputValue()

    await entry(page, 'Trade').click()
    const main = page.locator('main')
    // The page starts on the team just looked at.
    await expect(main.getByLabel('First side of the trade')).toHaveValue('0')
    await main.getByLabel('Second side of the trade').selectOption({ label: 'Boston Bruins' })
    await expect(main.getByText('Select the players each side gives up.')).toBeVisible()
    // Every player is listed with their attributes, goalies apart from skaters, and the list can be shortened.
    const boston = main.locator('.trade > section').nth(1)
    await expect(boston.locator('table')).toHaveCount(2)
    await expect(boston.locator('table').first().locator('thead th')).toHaveCount(6 + 14)
    await expect(boston.locator('table').first().locator('thead')).toContainText('GlH')
    await expect(boston.locator('table').last().locator('thead')).toContainText('ShP')
    const cell = boston.locator('table').last().locator('tbody tr').first().locator('td').nth(7)
    await expect(cell).toHaveText(/^[0-6]$/) // a rating, as its step 0-6
    await main.getByLabel('Show attributes as').selectOption('ranges')
    await expect(cell).toHaveText(/^\d+-\d+$|^99$/) // as the game shows it
    await main.getByLabel('Show attributes as').selectOption('ratings')
    await main.getByLabel('Show attributes', { exact: true }).uncheck()
    await expect(boston.locator('table').first().locator('thead th')).toHaveCount(6)
    await main.getByLabel('Show attributes', { exact: true }).check()
    await main.getByLabel(`${bruin} leaves Boston Bruins`).check()
    await main.getByLabel(`${duck} leaves Anaheim Mighty Ducks`).check()
    await expect(main.getByText(`Anaheim Mighty Ducks give ${duck}; Boston Bruins give ${bruin}.`)).toBeVisible()
    await expect(main.getByText(/positions? on the lines (is|are) held by players who would leave/).first()).toBeVisible()
    await shoot(page, { path: 'test-results/shots/trade.png', fullPage: true })

    // A team keeps at least one goalie: with both of Boston's leaving, the page says why it cannot be done.
    const goalieRows = main.locator('section').nth(1).locator('tbody tr')
    const goalies = [await goalieRows.nth(0).locator('td').nth(2).textContent(), await goalieRows.nth(1).locator('td').nth(2).textContent()]
    for (const goalie of goalies) await main.getByLabel(`${goalie} leaves Boston Bruins`).check()
    await expect(main.locator('p.error')).toContainText('Boston Bruins would have no goalie, and a team needs at least one.')
    await expect(main.getByRole('button', { name: 'Make this trade' })).toHaveCount(0)
    for (const goalie of goalies) await main.getByLabel(`${goalie} leaves Boston Bruins`).uncheck()

    await main.getByRole('button', { name: 'Make this trade' }).click()
    await expect(main.getByText(/^Done\. .* New on the Boston Bruins lines: .+ at .+ Undo takes it back\.$/)).toBeVisible()
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(page.locator(`input.name[value="${bruin}"]`)).toHaveCount(1)
    await expect(page.locator(`input.name[value="${duck}"]`)).toHaveCount(0)
    await expect(rows(page, 'Skaters')).toHaveCount(16)

    // Release them to the free agents, then sign them with Boston again.
    await entry(page, 'Trade').click()
    await main.getByLabel('Second side of the trade').selectOption({ label: 'Free agents (0)' })
    await expect(main.getByText('There are no free agents.')).toBeVisible()
    await main.getByLabel(`${bruin} leaves Anaheim Mighty Ducks`).check()
    await main.getByRole('button', { name: 'Make this trade' }).click()
    await expect(entry(page, /^Trade/)).toHaveText('Trade (1 free)')
    await entry(page, /Check ROM/).click()
    await expect(page.getByText('1 free agent is not on any team, and so not in the ROM.')).toBeVisible()

    await entry(page, /^Trade/).click()
    // A team already on one side cannot be chosen for the other.
    await expect(main.getByLabel('First side of the trade').locator('option', { hasText: 'Boston Bruins' })).toBeDisabled()
    await main.getByLabel('Second side of the trade').selectOption({ label: 'Free agents (1)' })
    await main.getByLabel('First side of the trade').selectOption({ label: 'Boston Bruins' })
    await main.getByLabel(`${bruin} leaves Free agents`).check()
    await main.getByRole('button', { name: 'Make this trade' }).click()
    await expect(entry(page, /^Trade/)).toHaveText('Trade')
    await team(page, 'Boston Bruins').click()
    await expect(page.locator(`input.name[value="${bruin}"]`)).toHaveCount(1)
    // One Undo takes back one trade.
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(page.locator(`input.name[value="${bruin}"]`)).toHaveCount(0)
  })

  test('saves a project file and opens it again over the ROM', async ({ page }) => {
    await openRom(page)
    await page.locator('input.rom-name').fill('Season_10')
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    const first = nameOf(rows(page, 'Skaters').first())
    const released = await nameOf(rows(page, 'Skaters').nth(2)).inputValue()
    await first.fill('Kept In Project')
    await entry(page, 'Trade').click()
    await page.locator('main').getByLabel('Second side of the trade').selectOption({ label: 'Free agents (0)' })
    await page.locator('main').getByLabel(`${released} leaves Anaheim Mighty Ducks`).check()
    await page.getByRole('button', { name: 'Make this trade' }).click()

    await entry(page, 'Project file').click()
    const main = page.locator('main')
    const saved = await downloadFrom(page, main.getByRole('button', { name: 'Save project file' }))
    expect(saved.suggestedFilename()).toBe('Season_10_project.json')
    const text = readFileSync(await saved.path(), 'utf8')
    const file = JSON.parse(text)
    expect(file.file).toBe('NOSE4Web project')
    expect(file.teams).toHaveLength(28)
    expect(file.freeAgents[0].player.name).toBe(released)
    expect(file.expansions.rosterSpace).toBe(1)
    // The room left with the work, to see it again once the project is open.
    const free = Number((await page.locator('header').textContent())!.match(/(\d+) bytes free/)![1])
    expect(free).toBeGreaterThan(0)

    // Start again from the ROM, as on another computer, and open the project.
    page.on('dialog', (dialog) => void dialog.accept())
    await romPicker(page).setInputFiles(romPath)
    await expect(nameOf(rows(page, 'Skaters').first())).not.toHaveValue('Kept In Project')
    await expect(page.locator('header')).toContainText(bytesFree(0))
    await entry(page, 'Project file').click()
    await main.locator('input[type=file]').setInputFiles({ name: 'Season_10_project.json', mimeType: 'application/json', buffer: Buffer.from(text) })
    await expect(main.getByText('The project is open.')).toBeVisible()
    await expect(page.locator('input.rom-name')).toHaveValue('Season_10')
    await expect(entry(page, /^Trade/)).toHaveText('Trade (1 free)')
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(nameOf(rows(page, 'Skaters').first())).toHaveValue('Kept In Project')
    await expect(page.locator('header')).toContainText(bytesFree(free)) // the roster space was made again

    await entry(page, 'Project file').click()
    await main.locator('input[type=file]').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') })
    await expect(main.getByText('This is not a project file.')).toBeVisible()
  })

  test('moves around the roster with the arrow keys, and sets stored values by typing', async ({ page }) => {
    await openRom(page)
    const skaters = rows(page, 'Skaters')
    const focused = () => page.evaluate(() => (document.activeElement as HTMLInputElement | null)?.value)
    const names = [await nameOf(skaters.nth(0)).inputValue(), await nameOf(skaters.nth(1)).inputValue(), await nameOf(skaters.nth(2)).inputValue()]

    await nameOf(skaters.nth(0)).click()
    await page.keyboard.press('ArrowDown')
    expect(await focused()).toBe(names[1])
    await page.keyboard.press('Enter')
    expect(await focused()).toBe(names[2])
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp')
    await page.keyboard.press('ArrowUp') // already at the top of the skaters
    expect(await focused()).toBe(names[0])

    // Right from the end of a name goes to the jersey number; Left in the middle of a name only moves the cursor.
    await page.keyboard.press('End')
    await page.keyboard.press('ArrowRight')
    expect(await focused()).toBe(await skaters.nth(0).locator('input.num').inputValue())
    await page.keyboard.press('Home')
    await page.keyboard.press('ArrowLeft')
    expect(await focused()).toBe(names[0])
    await page.keyboard.press('ArrowLeft')
    expect(await focused()).toBe(names[0])

    // In a list, the arrows move between boxes and leave the value alone.
    const agility = (row: number) => skaters.nth(row).locator('select.attribute').nth(1)
    const before = [await agility(0).inputValue(), await agility(1).inputValue()]
    await agility(0).focus()
    await page.keyboard.press('ArrowDown')
    await expect(agility(1)).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(skaters.nth(1).locator('select.attribute').nth(2)).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(agility(1)).toBeFocused()
    expect([await agility(0).inputValue(), await agility(1).inputValue()]).toEqual(before)

    // Showing stored values, typing a number sets it, two digits together as one number.
    await page.getByLabel('Show attributes as').selectOption('stored')
    await agility(1).focus()
    await page.keyboard.press('Digit4')
    await expect(agility(1)).toHaveValue('4')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Digit1')
    await page.keyboard.press('Digit2')
    await expect(agility(2)).toHaveValue('12')
    await expect(agility(1)).toHaveValue('4')

    // Plus and minus step the value in the box, on the main keys or the number pad.
    await agility(1).focus()
    await page.keyboard.press('NumpadAdd')
    await expect(agility(1)).toHaveValue('5')
    await page.keyboard.press('Equal') // the plus key without Shift
    await page.keyboard.press('Shift+Equal')
    await expect(agility(1)).toHaveValue('7')
    await page.keyboard.press('Minus')
    await page.keyboard.press('NumpadSubtract')
    await expect(agility(1)).toHaveValue('5')
    for (let i = 0; i < 20; i++) await page.keyboard.press('NumpadAdd')
    await expect(agility(1)).toHaveValue('15') // stored values go to 15
    await expect(agility(0)).toHaveValue(before[0])
    // Shown as ratings 0-6, they stop at the top and bottom of the rating's range, and typing a number sets one.
    await page.getByLabel('Show attributes as').selectOption('ratings')
    await agility(0).focus()
    await page.keyboard.press('Digit3')
    await expect(agility(0)).toHaveValue('3')
    await agility(0).focus()
    for (let i = 0; i < 20; i++) await page.keyboard.press('Minus')
    await expect(agility(0)).toHaveValue('0')
    await page.keyboard.press('NumpadAdd')
    await expect(agility(0)).toHaveValue('1')
    for (let i = 0; i < 20; i++) await page.keyboard.press('NumpadAdd')
    await expect(agility(0)).toHaveValue('6')
    // With the quick edit keys on as well, the box in hand is still the only thing changed.
    await moreRosterTools(page)
    await page.getByLabel('Quick edit keys').check()
    await tick(skaters.nth(4))
    const other = await agility(4).inputValue()
    await agility(0).focus()
    await page.keyboard.press('Minus')
    await expect(agility(0)).toHaveValue('5')
    await expect(agility(4)).toHaveValue(other)
    await page.getByLabel('Quick edit keys').uncheck()

    // The lines table moves the same way.
    const lineRows = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) }).locator('tbody tr')
    const centre = (row: number) => lineRows.nth(row).locator('select').nth(4)
    const was = await centre(0).inputValue()
    await centre(0).focus()
    await page.keyboard.press('ArrowDown')
    await expect(centre(1)).toBeFocused()
    await expect(centre(0)).toHaveValue(was)
  })

  test('holds the teams to the league\'s own rules', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Check ROM').click()
    const main = page.locator('main')
    await expect(main.getByText('Nothing to report.')).toBeVisible()
    // The rules are folded away until wanted.
    await expect(main.getByLabel('Players on a team, at most')).toBeHidden()
    await main.locator('summary', { hasText: "Your league's rules" }).click()

    // Nobody over 24 players, and at least 20.
    await main.getByLabel('Players on a team, at most').fill('24')
    await expect(main.getByRole('heading', { name: /Against your league's rules \(\d+\)/ })).toBeVisible()
    await expect(main.getByText("Has 25 players; the league's rules allow at most 24.").first()).toBeVisible()
    await main.getByLabel('Players on a team, at least').fill('20')
    await expect(main.getByText("Has 18 players; the league's rules ask for at least 20.")).toBeVisible()
    // The count beside Check ROM in the list takes them in.
    await expect(entry(page, /Check ROM/)).toHaveText(/^Check ROM \(\d+\)$/)
    await shoot(page, { path: 'test-results/shots/rules.png', fullPage: true })

    // Leaving a team out, and emptying a limit, each take findings away.
    const findings = main.locator('tbody tr').filter({ hasText: "the league's rules" })
    const before = await findings.count()
    expect(before).toBeGreaterThan(1)
    await main.getByText('Teams the rules do not apply to').click()
    await main.getByLabel('Anaheim Mighty Ducks', { exact: true }).check()
    await expect(main.getByText("Has 18 players; the league's rules ask for at least 20.")).toHaveCount(0)
    await expect.poll(() => findings.count()).toBeLessThan(before)
    const without = await findings.count()
    await main.getByLabel('Players on a team, at most').fill('')
    await expect.poll(() => findings.count()).toBeLessThan(without)

    // Fixing the team clears its finding: go to it from the list and add players.
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    const florida = main.locator('tbody tr').filter({ hasText: "Has 17 players; the league's rules ask for at least 20." })
    await florida.getByRole('button', { name: 'Florida Panthers' }).click()
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Add defenceman' }).click()
    await entry(page, /Check ROM/).click()
    await expect(main.getByText("Has 17 players; the league's rules ask for at least 20.")).toHaveCount(0)

    // The rules are kept with the work, and can be cleared.
    await expect(main.getByLabel('Players on a team, at least')).toHaveValue('20')
    await main.getByLabel('No two players on a team with the same number').check()
    await main.getByRole('button', { name: 'Clear the rules' }).click()
    await expect(main.getByLabel('Players on a team, at least')).toHaveValue('')
    await expect(main.getByLabel('No two players on a team with the same number')).not.toBeChecked()
    await expect(main.getByRole('heading', { name: /Against your league's rules/ })).toHaveCount(0)
  })

  test('keeps free agents in the spreadsheet files', async ({ page }) => {
    await openRom(page)
    await page.locator('input.rom-name').fill('Season_10')
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    const released = await nameOf(rows(page, 'Skaters').nth(4)).inputValue()
    await entry(page, 'Trade').click()
    await page.locator('main').getByLabel('Second side of the trade').selectOption({ label: 'Free agents (0)' })
    await page.locator('main').getByLabel(`${released} leaves Anaheim Mighty Ducks`).check()
    await page.getByRole('button', { name: 'Make this trade' }).click()

    await entry(page, 'Spreadsheet files').click()
    const row = page.locator('main tr').filter({ hasText: 'Season_10_freeagents.csv' })
    const file = await downloadFrom(page, row.getByRole('button', { name: 'Export CSV' }))
    expect(file.suggestedFilename()).toBe('Season_10_freeagents.csv')
    const text = readFileSync(await file.path(), 'utf8')
    const lines = text.trim().split(/\r?\n/)
    expect(lines).toHaveLength(2)
    expect(lines[0]).toContain('Position,Name,Jersey,Overall,League value')
    expect(lines[1]).toContain(released)

    // A pool prepared in a spreadsheet: the one released, and a prospect typed in.
    const prospect = ['G', 'Draft Pick', '30', '', '', ...new Array<string>(14).fill('3')].join(',')
    const edited = [...lines, prospect].join('\r\n') + '\r\n'
    await page.locator('main input[type=file][accept*="csv"]').setInputFiles({ name: 'Season_10_freeagents.csv', mimeType: 'text/csv', buffer: Buffer.from(edited) })
    await expect(page.locator('.outcome')).toContainText('Set 2 free agents.')
    await expect(entry(page, /^Trade/)).toHaveText('Trade (2 free)')
    await entry(page, /^Trade/).click()
    await page.locator('main').getByLabel('Second side of the trade').selectOption({ label: 'Free agents (2)' })
    await expect(page.locator('main').getByLabel('Draft Pick leaves Free agents')).toBeVisible()
  })

  test('releases and signs free agents from a team\'s page, and saves a roster card', async ({ page }) => {
    await openRom(page)
    await page.getByRole('button', { name: 'Add 934 bytes of roster space' }).click()
    // With no free agents there is nothing to sign, so the button is not shown.
    await expect(page.getByRole('button', { name: 'Sign', exact: true })).toHaveCount(0)
    const skater = rows(page, 'Skaters').nth(3)
    const released = await nameOf(skater).inputValue()
    await tick(skater)
    await page.getByRole('button', { name: 'Release selected' }).click()
    await expect(page.getByText('Released 1 player to the free agents.')).toBeVisible()
    await expect(rows(page, 'Skaters')).toHaveCount(15)
    await expect(entry(page, /^Trade/)).toHaveText('Trade (1 free)')

    // Signed by another team, from that team's own page.
    await team(page, 'Boston Bruins').click()
    await expect(page.getByLabel('Free agent to sign').locator('option')).toHaveText([new RegExp(`^F ${released} \\(\\d+\\)$`)])
    // Boston has 15 forwards, the most a team can: it asks first.
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Sign', exact: true }).click()
    await expect(page.getByText(`Signed ${released}.`)).toBeVisible()
    await expect(page.locator(`input.name[value="${released}"]`)).toHaveCount(1)
    await expect(entry(page, /^Trade/)).toHaveText('Trade')

    // A goalie can be released too, as long as the team keeps one.
    await expect(rows(page, 'Goalies')).toHaveCount(2)
    await tick(rows(page, 'Goalies').first())
    await page.getByRole('button', { name: 'Release selected' }).click()
    await expect(page.getByText('Released 1 player to the free agents.')).toBeVisible()
    await expect(rows(page, 'Goalies')).toHaveCount(1)

    // The roster as a picture.
    await moreRosterTools(page)
    await page.getByRole('button', { name: 'Roster card (PNG)…' }).click()
    const card = await downloadFrom(page, page.getByRole('button', { name: 'Make card' }))
    expect(card.suggestedFilename()).toBe('Boston_Bruins_roster.png')
    const png = readFileSync(await card.path())
    expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
    const [width, height] = [png.readUInt32BE(16), png.readUInt32BE(20)]
    expect(width).toBeGreaterThan(1500)
    expect(height).toBeGreaterThan(1000)
    mkdirSync('test-results/shots', { recursive: true })
    writeFileSync('test-results/shots/roster-card.png', png)
  })

  test('rearranges the attribute columns on every page, and makes a roster card with its own choices', async ({ page }) => {
    await openRom(page)
    const headings = (table: Locator) => table.locator('thead th').allTextContents()
    const skaterTable = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Skaters', exact: true }) }).locator('table')
    // The league's order: name, position and number first as before, then Wgt, Chk, Spd and so on.
    expect((await headings(skaterTable)).slice(7, 11)).toEqual(['Wgt', 'Chk', 'Spd', 'Agl'])
    const goalieTable = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Goalies', exact: true }) }).locator('table')
    expect((await headings(goalieTable)).slice(7, 11)).toEqual(['Wgt', 'PkC', 'Spd', 'Agl'])

    // Checking moved down one, after Speed.
    await page.getByRole('button', { name: 'Columns…' }).click()
    await page.getByRole('button', { name: 'Move Checking down' }).click()
    await expect.poll(async () => (await headings(skaterTable)).slice(7, 11)).toEqual(['Wgt', 'Spd', 'Chk', 'Agl'])
    // The boxes follow their headings.
    await expect(rows(page, 'Skaters').first().locator('select.attribute').nth(2)).toHaveAttribute('aria-label', /^Checking of /)

    // The Trade page shows the same order, and it stays after a reload of the page's state.
    await entry(page, 'Trade').click()
    const main = page.locator('main')
    const skaters = main.locator('.trade > section').first().locator('table').last()
    await expect.poll(async () => (await headings(skaters)).slice(6, 10)).toEqual(['Wgt', 'Spd', 'Chk', 'Agl'])
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('nose4web.columnOrder.skaters')).length)).toBe(1)

    // Reset puts the league's order back everywhere.
    await main.getByRole('button', { name: 'Columns…' }).click()
    await main.getByRole('group', { name: 'Order of the attribute columns' }).getByRole('button', { name: 'Reset to default' }).first().click()
    await expect.poll(async () => (await headings(skaters)).slice(6, 10)).toEqual(['Wgt', 'Chk', 'Spd', 'Agl'])

    // The roster card: sorted by Speed, the game's 0-6 ratings, no overall, made without an error.
    await team(page, 'Boston Bruins').click()
    await moreRosterTools(page)
    await page.getByRole('button', { name: 'Roster card (PNG)…' }).click()
    const choices = page.getByRole('group', { name: 'Roster card choices' })
    await choices.getByLabel('Sort skaters by', { exact: true }).selectOption({ label: 'Speed, highest first' })
    await choices.getByLabel('Reverse goalies').check()
    await choices.getByLabel('Ratings on the card', { exact: true }).selectOption({ label: 'Ratings 0-6 as the game stores them' })
    await choices.getByLabel('Show overall').uncheck()
    await choices.getByRole('button', { name: 'Move Weight down' }).first().click()
    const card = await downloadFrom(page, choices.getByRole('button', { name: 'Make card' }))
    expect(card.suggestedFilename()).toBe('Boston_Bruins_roster.png')
    const png = readFileSync(await card.path())
    expect([...png.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
    await expect(page.locator('p.error')).toHaveCount(0)
    mkdirSync('test-results/shots', { recursive: true })
    writeFileSync('test-results/shots/roster-card-options.png', png)
    // The choices are kept, and the column move shows on the team's table too.
    await expect.poll(async () => (await headings(skaterTable)).slice(7, 9)).toEqual(['Chk', 'Wgt'])
    await openRom(page)
    await moreRosterTools(page)
    await page.getByRole('button', { name: 'Roster card (PNG)…' }).click()
    await expect(page.getByLabel('Sort skaters by', { exact: true })).toHaveValue('attribute:2')
    await expect(page.getByLabel('Show overall')).not.toBeChecked()
  })

  test('lists changes as you go, and starts a new season', async ({ page }) => {
    await openRom(page)
    await page.locator('input.rom-name').fill('Season_12')
    await expect(entry(page, /^Changes/)).toHaveText('Changes')
    await entry(page, /^Changes/).click()
    const main = page.locator('main')
    await expect(main.getByText('Nothing has changed since the ROM was opened.')).toBeVisible()
    await expect(main.getByLabel(/Since the season began/)).toBeDisabled()

    // A rename and a re-rating show up at once.
    await team(page, 'Anaheim Mighty Ducks').click()
    const first = rows(page, 'Skaters').first()
    const player = await nameOf(first).inputValue()
    await first.locator('select.attribute').nth(2).selectOption({ index: 6 })
    await page.locator('.fields input').first().fill('Orange County')
    await expect(entry(page, /^Changes/)).toHaveText('Changes (2)')
    await entry(page, /^Changes/).click()
    await expect(main.getByText('Location: "Anaheim" to "Orange County".')).toBeVisible()
    await expect(main.getByText(new RegExp(`^${player}: Spd .* to 99\\.$`))).toBeVisible()
    await expect(main.getByText('Overall ratings, biggest change first (1)')).toBeVisible()
    const report = await downloadFrom(page, main.getByRole('button', { name: 'Download report' }))
    expect(report.suggestedFilename()).toBe('Season_12_changes.txt')
    expect(readFileSync(await report.path(), 'utf8')).toContain('Changes from the ROM as opened to Season_12')
    await shoot(page, { path: 'test-results/shots/changes.png', fullPage: true })

    // Start the next season, on its own page: the old one is saved, the name moves on, and the count starts again.
    await main.getByRole('button', { name: 'Go to New season' }).click()
    await expect(page.getByRole('heading', { name: 'New season', exact: true })).toBeVisible()
    await expect(main.getByLabel('Name for the new season')).toHaveValue('Season_13')
    const saved = await downloadFrom(page, main.getByRole('button', { name: 'Start Season_13' }))
    expect(saved.suggestedFilename()).toBe('Season_12_project.json')
    await expect(page.locator('input.rom-name')).toHaveValue('Season_13')
    await expect(main.getByText('Season_13 has begun.', { exact: false })).toBeVisible()
    await entry(page, /^Changes/).click()
    await expect(main.getByText('Nothing has changed since the season began.')).toBeVisible()
    await expect(entry(page, /^Changes/)).toHaveText('Changes')
    await expect(main.getByLabel(/Since Season_13 began/)).toBeChecked()
    // What was done before the season is still there to see.
    await main.getByLabel('Since this ROM was opened').check()
    await expect(main.getByText('Location: "Anaheim" to "Orange County".')).toBeVisible()

    await team(page, 'Boston Bruins').click()
    await nameOf(rows(page, 'Skaters').first()).fill('New Signing')
    await entry(page, /^Changes/).click()
    await expect(main.getByText(/was renamed New Signing\.$/)).toBeVisible()
    await expect(main.getByText('Location: "Anaheim" to "Orange County".')).toHaveCount(0)
  })

  test('offers to match teams by name, and to convert weights from another era', async ({ page }) => {
    await openRom(page)
    await entry(page, 'Picture files').click()
    const main = page.locator('main')
    await expect(main.getByText('Each file goes to the team at the number in its name.')).toBeVisible()
    await main.getByLabel('Match teams by name').check()
    await expect(main.getByText('Each file goes to the team named in it')).toBeVisible()
    const red = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 48
      const context = canvas.getContext('2d')!
      context.fillStyle = '#ff0000'
      context.fillRect(0, 0, 48, 48)
      return canvas.toDataURL('image/png').split(',')[1]
    })
    // Numbered for Anaheim's place, named for Boston: by name it is Boston's.
    await main.locator('input[type=file]').setInputFiles([
      { name: '01_Boston_Bruins_menu_logo.png', mimeType: 'image/png', buffer: Buffer.from(red, 'base64') },
      { name: '02_Springfield_Atoms_menu_logo.png', mimeType: 'image/png', buffer: Buffer.from(red, 'base64') },
    ])
    await expect(main.getByText('Boston Bruins: Menu logo')).toBeVisible()
    await expect(main.getByText('this ROM has no team called Springfield Atoms.')).toBeVisible()

    await entry(page, 'Project file').click()
    await main.getByLabel('Match teams by name').check()
    await expect(main.getByText("Each team's work goes to the team with the same name in this ROM")).toBeVisible()

    // Spreadsheet rows too: a lines file whose row is numbered for one team and named for another.
    await entry(page, 'Spreadsheet files').click()
    await expect(main.getByText('Normally each row goes to the team at its team number')).toBeVisible()
    await main.getByLabel('Match teams by name').check()
    const csv = ['Team,Team name,Line,G,LD,RD,LW,C,RW,EA', '1,Springfield Atoms,NLC,#1,#3,#4,#5,#6,#7,#8'].join('\r\n') + '\r\n'
    await main.locator('input[type=file][accept*="csv"]').setInputFiles({ name: 'S_lines.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) })
    await expect(page.locator('.outcome')).toContainText('this ROM has no team called "Springfield Atoms".')
    const named = csv.replace('1,Springfield Atoms', '1,boston bruins')
    await main.locator('input[type=file][accept*="csv"]').setInputFiles({ name: 'S_lines.csv', mimeType: 'text/csv', buffer: Buffer.from(named) })
    await expect(page.locator('.outcome')).toContainText('Updated 1 line.')
    await team(page, 'Boston Bruins').click()
    const nlc = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) }).locator('tbody tr').first()
    await expect(nlc.locator('select').nth(1)).toHaveValue('3')
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(nlc.locator('select').nth(1)).not.toHaveValue('3') // numbered 1 in the file, but not named

    await entry(page, 'Bulk changes').click()
    await main.getByLabel('Attribute to change').selectOption({ label: 'Weight' })
    await expect(main.getByLabel('Kind of change').locator('option', { hasText: 'Convert from another era' })).toHaveCount(1)
    await main.getByLabel('Kind of change').selectOption({ label: "Convert from another era's weights" })
    await main.getByLabel('Base weight the players were set for').selectOption('148')
    await main.getByLabel('Teams to change').selectOption({ label: 'Boston Bruins' })
    await expect(main.getByRole('button', { name: /^Apply to \d+ players$/ })).toBeEnabled()
    await expect(main.locator('tbody tr').first()).toContainText(/\d+ to \d+/)
    // For anything but weight the choice is not there.
    await main.getByLabel('Attribute to change').selectOption({ label: 'Speed' })
    await expect(main.getByLabel('Kind of change').locator('option', { hasText: 'Convert from another era' })).toHaveCount(0)
    await expect(main.getByLabel('Kind of change')).toHaveValue('raise')
  })

  test('edits the six team ratings and resets them', async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(main.getByLabel('Offence rating')).toHaveValue('0')
    await expect(main.getByLabel('Defence rating')).toHaveValue('7')
    await expect(main.getByLabel('Away rating')).toHaveValue('3')
    await main.getByLabel('Offence rating').selectOption('4')
    await main.getByLabel('Away rating').selectOption('0')
    await entry(page, /^Changes/).click()
    await expect(main.getByText('Offence rating: 0 to 4.')).toBeVisible()
    await expect(main.getByText('Away rating: 3 to 0.')).toBeVisible()
    await team(page, 'Anaheim Mighty Ducks').click()
    await shoot(page, { path: 'test-results/shots/team-ratings.png' })
    await main.getByRole('button', { name: 'Reset team ratings' }).click()
    await expect(main.getByLabel('Offence rating')).toHaveValue('0')
    await expect(main.getByLabel('Away rating')).toHaveValue('3')
  })

  test("takes another ROM's hacks, to apply them here", async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    await entry(page, 'Hacks').click()
    // A league ROM as the editor makes one: opened, hacked and downloaded.
    const league = buildRom(applyHacks(readRom(new Uint8Array(readFileSync(romPath))), { ...NO_HACKS, passFix: true, faceoffFix: true, goalieHold: 300 }))
    await main.getByLabel('Copy hacks from another ROM').setInputFiles({ name: 'league.bin', mimeType: 'application/octet-stream', buffer: Buffer.from(league) })
    await expect(main.getByText("Set to league.bin's hacks.")).toBeVisible()
    await expect(main.locator('.outcome li')).toHaveText(['Rocket pass fix: off to on.', 'Faceoffs on the dots: off to on.', 'Goalie hold time: 2.33 seconds to 5 seconds.'])
    await expect(main.getByLabel('Goalie hold time')).toHaveValue('5')
    await main.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(main.getByText('Done: 3 changes to the game. Undo puts it back.')).toBeVisible()
    const rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    expect(detectHacks(rom.bytes).choices).toMatchObject({ passFix: true, faceoffFix: true, goalieHold: 300 })
  })

  test('turns on the recommended fixes, and copies the hacks for Discord', async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    await entry(page, 'Hacks').click()
    await main.getByLabel('Faceoffs on the dots').selectOption('on')
    await main.getByRole('button', { name: 'Turn on the recommended fixes' }).click()
    await expect(main.locator('.outcome li')).toHaveText([
      'Second-assist bug fix: off to on.',
      'One-timer assist fix: off to on.',
      'Regained-puck assist fix: off to on.',
      'Hot and cold bonuses: as the original game has them to Edit Lines matches players.',
      // The ROM's main menu starts with line changes off.
      "Three stars: the original game's to improved, for line changes off.",
      // Not the weight bug and C-then-B fix (the commissioner's choice).
      'Aggression bug fix: off to on.',
      'Power play and penalty kill fix: off to on.',
      'Comeback bonus fix: off to on.',
      'Rocket pass fix: off to on.',
      'One-timer open net fix: off to on.',
      'Repeated checks fix: off to on.',
      // A choice made already is kept.
      'Faceoffs on the dots: off to on.',
      'Runaway speed fix: off to on.',
      'Penalty shot table fix: off to on.',
      'Penalty shot fixes: off to on.',
      "Computer forwards' awareness fix: off to on.",
      'Computer centres\' defence fix: off to on.',
      'Goalie turning fix: off to on.',
      "Bottom goalie's stick fix: off to on.",
      'Bottom net shot aim fix: off to on.',
      'Short-handed lineup fix: off to on.',
      'Line change freeze fix: off to on.',
      'Stars of the Game crash fix: off to on.',
      'Faceoff freeze fix: off to on.',
      'Matchup pictures colour fix: off to on.',
      'Faceoff fade-in fix: off to on.',
      'Count stick deflections as shots: off to on.',
      'Calls during a delayed penalty: off to on.',
      'B-checks with penalties off: as in the original game to as with penalties on.',
      // The commissioner's additions of 2026-12-16 (the Fights page only with fighting in the ROM).
      'Giveaways and takeaways: off to on.',
      'Blocked shots: off to on.',
      'Posts: off to on.',
      'Time on ice in Player Stats: off to on.',
      // And of 2026-12-25.
      'Speed-up: fewer slowdowns: off to on.',
    ])
    await expect(main.getByRole('button', { name: 'Turn on the recommended fixes' })).toBeDisabled()
    await main.getByLabel('Goalie hold time').fill('5')
    await main.getByRole('button', { name: 'Apply', exact: true }).click()
    // Each hack explained, as messages Discord takes.
    await main.getByRole('button', { name: "Copy this ROM's hacks for Discord" }).click()
    const messages = main.locator('textarea.discord-text')
    await expect(messages.first()).toHaveValue(/^\*\*Hacks in nhl94\*\* \(NHL '94 for the Genesis\)\n/)
    const texts = await messages.evaluateAll((areas) => areas.map((area) => (area as HTMLTextAreaElement).value))
    for (const text of texts) expect(text.length).toBeLessThanOrEqual(2000)
    const explained = texts.join('\n')
    expect(explained).toContain('- **Rocket pass fix**: Passes travel at their proper speed')
    expect(explained).toContain('- **Goalie hold time**: A goalie may hold the puck 5 seconds before the whistle')
    // Or the names only.
    await main.getByLabel('explain each hack').uncheck()
    await expect(main.getByLabel("This ROM's hacks for Discord")).toHaveValue(
      [
        '**Hacks in nhl94**',
        '- **Second-assist bug fix**',
        '- **One-timer assist fix**',
        '- **Regained-puck assist fix**',
        '- **Aggression bug fix**',
        '- **Power play and penalty kill fix**',
        '- **Comeback bonus fix**',
        '- **One-timer open net fix**',
        '- **Repeated checks fix**',
        '- **Rocket pass fix**',
        '- **Faceoffs on the dots**',
        '- **Runaway speed fix**',
        '- **Penalty shot table fix**',
        '- **Penalty shot fixes**',
        "- **Computer forwards' awareness fix**",
        "- **Computer centres' defence fix**",
        '- **Goalie turning fix**',
        "- **Bottom goalie's stick fix**",
        '- **Bottom net shot aim fix**',
        '- **Short-handed lineup fix**',
        '- **Line change freeze fix**',
        '- **Stars of the Game crash fix**',
        '- **Faceoff freeze fix**',
        '- **Matchup pictures colour fix**',
        '- **Faceoff fade-in fix**',
        '- **Speed-up: fewer slowdowns**',
        '- **Count stick deflections as shots**',
        '- **Time on ice in Player Stats**',
        '- **Giveaways and takeaways**',
        '- **Blocked shots**',
        '- **Posts**',
        '- **Three stars**: improved, for line changes off',
        '- **Hot and cold bonuses**: Edit Lines matches players',
        '- **Calls during a delayed penalty**',
        '- **B-checks with penalties off**: as with penalties on',
        '- **Goalie hold time**: 5 seconds (the original game has 2.33 seconds)',
      ].join('\n'),
    )
    // The hack sheet explains the same hacks for the league's owners.
    const sheet = await downloadFrom(page, main.getByRole('button', { name: 'Download hack sheet' }))
    expect(sheet.suggestedFilename()).toBe('nhl94_hacks.html')
    const html = readFileSync(await sheet.path(), 'utf8')
    expect(html).toContain('<title>Hacks in nhl94</title>')
    expect(html).toContain('<h2>Fixes</h2>')
    expect(html).toContain('no more &quot;rocket passes&quot;')
    expect(html).toContain("A goalie may hold the puck 5 seconds before the whistle, longer than the original game's 2.33.")
    // Undone, the post follows the ROM.
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(main.getByLabel("This ROM's hacks for Discord")).toHaveValue('**Hacks in nhl94**\nNone: it plays as the original game.')
  })

  test('changes how the game plays from the Hacks page', async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    await entry(page, 'Hacks').click()
    await expect(main.getByLabel('Goalie hold time')).toHaveValue('2.33')
    await expect(main.getByLabel('Stopping and turning')).toHaveValue('150')
    await main.getByLabel('Goalie hold time').fill('4')
    await main.getByLabel('Goalie range up the ice').fill('224')
    await main.getByLabel('Real-time clock').selectOption('on')
    await main.getByLabel('Rocket pass fix').selectOption('on')
    // A number the game cannot take is marked and not passed on.
    await main.getByLabel('Speed burst').fill('500')
    await expect(main.getByLabel('Speed burst')).toHaveAttribute('aria-invalid', 'true')
    await expect(main.locator('.outcome li')).toHaveText([
      'Rocket pass fix: off to on.',
      'Goalie hold time: 2.33 seconds to 4 seconds.',
      'Goalie range up the ice: 231 to 224.',
      'Real-time clock: off to on.',
    ])
    await shoot(page, { path: 'test-results/shots/hacks-play.png', fullPage: true })
    await main.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(main.getByText('Done: 4 changes to the game. Undo puts it back.')).toBeVisible()
    await expect(main.getByLabel('Rocket pass fix')).toHaveValue('on')
    await expect(main.getByLabel('Goalie hold time')).toHaveValue('4')
    await expect(main.getByLabel('Speed burst')).toHaveValue('0')
    await expect(main.getByText('The original game has 231, and this ROM has 224.')).toBeAttached()
    await expect(entry(page, /^Changes/)).toHaveText('Changes (4)')
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(main.getByLabel('Goalie hold time')).toHaveValue('2.33')
  })

  test('sets the hit energy by how many knockdowns empty a skater', async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    await entry(page, 'Hacks').click()
    await main.getByRole('button', { name: 'Use 5 knockdowns to empty a skater' }).click()
    await expect(main.getByLabel('Energy lost when knocked down')).toHaveValue('819')
    await expect(main.getByLabel('Energy lost when held or hooked')).toHaveValue('410')
    await expect(main.getByRole('button', { name: 'Use 5 knockdowns to empty a skater' })).toHaveText('Set')
    await expect(main.getByRole('button', { name: 'Apply', exact: true })).toBeEnabled()
  })

  test('applies hacks to the game, undoes them, and reopens a hacked ROM', async ({ page }) => {
    await openRom(page)
    const main = page.locator('main')
    const apply = main.getByRole('button', { name: 'Apply', exact: true })
    await entry(page, 'Hacks').click()
    await expect(main.getByText('Nothing is set to change.')).toBeVisible()
    await expect(apply).toBeDisabled()
    await expect(main.getByLabel("smozoma's weight bug fix (legacy)")).toHaveValue('off')
    // The fix for the weight bug comes first; smozoma's is kept at the foot of the page.
    await expect(main.locator('section').filter({ has: page.getByRole('heading', { name: 'Fixes' }) }).locator('.hack b').first()).toHaveText('Weight bug and C-then-B fix')
    await expect(main.locator('section').filter({ has: page.getByRole('heading', { name: 'Legacy hacks' }) }).getByLabel("smozoma's weight bug fix (legacy)")).toBeVisible()
    await expect(main.getByLabel('Base weight')).toHaveValue('140')

    await main.getByLabel('Second-assist bug fix').selectOption('on')
    await main.getByLabel('Rating scale').selectOption('wide')
    // The pairing whose code looks mistaken is not offered.
    await expect(main.getByLabel('Hot and cold bonuses').locator('option[value=linesMatchPlayers]')).toHaveAttribute('disabled', '')
    await main.getByLabel('Rating scale').selectOption('narrow')
    await main.getByLabel('Hot and cold bonuses').selectOption('linesMatchPlayers')
    await main.getByLabel('Rating scale').selectOption('wide')
    await expect(main.getByLabel('Hot and cold bonuses')).toHaveValue('original')
    await main.getByLabel('Hot and cold bonuses').selectOption('disabled')
    await expect(main.getByRole('button', { name: 'Use that season' })).toBeDisabled()
    await main.getByLabel('Season year').fill('2010')
    await main.getByRole('button', { name: 'Use 144 pounds' }).click()
    await expect(main.getByLabel('Base weight')).toHaveValue('144')
    await expect(main.locator('.outcome li')).toHaveText([
      'Second-assist bug fix: off to on.',
      'Rating scale: 0 to 6 to 0 to 15.',
      'Hot and cold bonuses: as the original game has them to no bonuses.',
      'Base weight: 140 pounds to 144 pounds.',
    ])
    await expect(main.locator('.outcome')).toContainText('0, 1, 2, 3, 4, 5, 6 become 0, 3, 5, 8, 10, 13, 15')
    await shoot(page, { path: 'test-results/shots/hacks.png', fullPage: true })

    // Nothing has happened yet; setting it back leaves nothing to do.
    await expect(page.locator('header')).not.toContainText('0–15 ratings')
    await main.getByRole('button', { name: 'Set back to what the ROM has' }).click()
    await expect(main.getByText('Nothing is set to change.')).toBeVisible()

    await main.getByLabel('Rating scale').selectOption('wide')
    await main.getByLabel('Three stars').selectOption('linesOff')
    await expect(main.locator('.outcome')).toContainText('The improved three stars count checks only')
    await main.getByLabel('Bodycheck statistics').selectOption('on')
    await expect(main.locator('.outcome')).not.toContainText('The improved three stars count checks only')
    await apply.click()
    await expect(main.getByText('Done: 3 changes to the game. Undo puts it back.')).toBeVisible()
    await expect(page.locator('header')).toContainText('NHL 94, 0–15 ratings')
    await expect(main.getByLabel('Rating scale')).toHaveValue('wide')
    await expect(apply).toBeDisabled()
    // The hacks are the only changes: every player is as they were, on the new scale.
    await expect(entry(page, /^Changes/)).toHaveText('Changes (3)')
    await entry(page, /^Changes/).click()
    await expect(main.getByRole('heading', { name: 'Hacks', exact: true })).toBeVisible()
    await expect(main.getByText('Rating scale: 0 to 6 to 0 to 15.')).toBeVisible()
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(main.getByText('This ROM has been set up for ratings from 0 to 15')).toBeVisible()
    await expect(entry(page, /Check ROM/)).toHaveText('Check ROM')

    // One Undo takes the hacks out, and Redo puts them back.
    await page.getByRole('button', { name: 'Undo', exact: true }).click()
    await expect(page.locator('header')).not.toContainText('0–15 ratings')
    await expect(entry(page, /^Changes/)).toHaveText('Changes')
    await page.getByRole('button', { name: 'Redo', exact: true }).click()
    await expect(page.locator('header')).toContainText('NHL 94, 0–15 ratings')

    // The downloaded ROM opens as a hacked ROM, with the hacks shown as there.
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    await romPicker(page).setInputFiles(await download.path())
    await expect(teamList(page).locator('option')).toHaveCount(28)
  await expect(pageEntries(page)).toHaveCount(22)
    await expect(page.locator('header')).toContainText('NHL 94, 0–15 ratings')
    await expect(entry(page, /^Changes/)).toHaveText('Changes')
    await entry(page, 'Hacks').click()
    await expect(main.getByLabel('Rating scale')).toHaveValue('wide')
    await expect(main.getByLabel('Three stars')).toHaveValue('linesOff')
    await expect(main.getByLabel('Bodycheck statistics')).toHaveValue('on')
    await expect(main.getByLabel('Second-assist bug fix')).toHaveValue('off')
    // And they come out again, back to the plain game.
    await main.getByLabel('Rating scale').selectOption('narrow')
    await main.getByLabel('Three stars').selectOption('original')
    await main.getByLabel('Bodycheck statistics').selectOption('off')
    await apply.click()
    await expect(page.locator('header .brand').nth(1)).toHaveText('NHL 94')
  })

  test('keeps the work through a reload', async ({ page }) => {
    page.on('dialog', (dialog) => void dialog.accept()) // the "leave site?" prompt
    await openRom(page)
    await page.locator('input.rom-name').fill('My_League')
    const player = await nameOf(rows(page, 'Skaters').first()).inputValue()
    await rows(page, 'Skaters').first().locator('input.num').first().fill('88')
    await expect(page.getByText('Not downloaded yet')).toBeVisible()
    // The work is stored a moment after the last edit: wait until the browser's storage has it.
    const stored = () =>
      page.evaluate(
        (name) =>
          new Promise<boolean>((done) => {
            const request = indexedDB.open('nose4web')
            // Not there yet: leave it for the app to make, with its store.
            request.onupgradeneeded = () => request.transaction!.abort()
            request.onerror = () => done(false)
            request.onsuccess = () => {
              const database = request.result
              try {
                const get = database.transaction('session', 'readonly').objectStore('session').get('current')
                get.onsuccess = () => {
                  const session = get.result as { name: string; unsaved: boolean; project: { teams: { players: { name: string; jersey: number }[] }[] } } | undefined
                  done(!!session && session.name === 'My_League' && session.unsaved && session.project.teams[0].players.some((p) => p.name === name && p.jersey === 0x88))
                  database.close()
                }
                get.onerror = () => {
                  done(false)
                  database.close()
                }
              } catch {
                done(false)
                database.close()
              }
            }
          }),
        player,
      )
    await expect.poll(stored).toBe(true)

    await page.reload()
    await expect(page.getByText('with changes not yet downloaded')).toBeVisible()
    await page.getByRole('button', { name: 'Continue editing My_League' }).click()
    await expect(rows(page, 'Skaters').first().locator('input.num').first()).toHaveValue('88')
    await expect(page.locator('input.rom-name')).toHaveValue('My_League')
    await expect(page.getByText('Not downloaded yet')).toBeVisible()

    // Discarding it asks first.
    await page.reload()
    page.removeAllListeners('dialog')
    let asked = ''
    page.once('dialog', (dialog) => {
      asked = dialog.message()
      void dialog.dismiss()
    })
    await page.getByRole('button', { name: 'Discard it' }).click()
    expect(asked).toContain('Discard your work on My_League?')
    await expect(page.getByRole('button', { name: 'Continue editing My_League' })).toBeVisible()
    page.once('dialog', (dialog) => void dialog.accept())
    await page.getByRole('button', { name: 'Discard it' }).click()
    await expect(page.getByRole('button', { name: 'Continue editing My_League' })).toHaveCount(0)
  })
})

// Hacked ROMs on this computer, named in tests/local.json (not part of the
// project), and the SNES game and NHL '95 as they came, at ../NHL94.smc and
// ../NHL95/NHL_95.bin. Each is opened and walked through every page, to catch
// anything that breaks the editor on a ROM unlike the original game (whose own
// pages the tests at different window widths walk through).
type LocalRoms = { league30Rom?: string; otherRoms?: string[]; snesRoms?: string[]; nhl95Roms?: string[] }
const localPath = resolve(process.cwd(), 'tests', 'local.json')
const local: LocalRoms = (() => {
  try {
    return existsSync(localPath) ? (JSON.parse(readFileSync(localPath, 'utf8')) as LocalRoms) : {}
  } catch {
    // A local.json that cannot be read names no ROMs; the rest of the tests still run.
    return {}
  }
})()
const hackRoms = [local.league30Rom, ...(local.otherRoms ?? []), 'NHL94.smc', ...(local.snesRoms ?? []), 'NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])]
  .filter((name): name is string => !!name)
  // Within 540 bytes of nhl94capitalism2.bin: the unit tests open both, and the pages would show nothing new.
  .filter((name) => name !== 'nhl94juiced.bin')
  .map((name) => resolve(process.cwd(), '..', name))
  .filter((path) => existsSync(path))

test.describe("with the hacked ROMs, the SNES game and NHL '95 on this computer", () => {
  test.skip(hackRoms.length === 0, 'needs ROMs listed in tests/local.json, ../NHL94.smc or ../NHL95/NHL_95.bin')

  // Numbered, so that no ROM's name appears in the test results.
  hackRoms.forEach((path, n) => {
    test(`hack ${n + 1} opens and every page works`, async ({ page }) => {
      const errors = watchErrors(page)
      const rom = readRom(new Uint8Array(readFileSync(path)))
      const snes = rom.game.platform === 'snes'
      await page.goto('/')
      await romPicker(page).setInputFiles({ name: `hack_${n + 1}.${snes ? 'smc' : 'bin'}`, mimeType: 'application/octet-stream', buffer: readFileSync(path) })
      await expect(page.locator('nav button').first()).toBeVisible()
      await expect(page.locator('header')).toContainText(rom.game.title)
      // Every team is listed, and nothing about the ROM as it stands is a
      // problem, but for a player twice on a line, as some league ROMs have, and
      // the 2-on-2 ROMs' playoff draws, which leave out their first two teams.
      await expect(teamList(page).locator('option')).toHaveCount(rom.teams.length)
      // Every page, but on EVO, whose rebuilt game has no Game settings or Hacks page here.
      const evo = rom.game.title === 'NHL 94: EVO'
      await expect(pageEntries(page)).toHaveCount(evo ? 20 : 22)
      for (const name of ['Game settings', 'Hacks']) await expect(pageEntries(page).filter({ hasText: name })).toHaveCount(evo ? 0 : 1)
      const problems = checkProject(rom).filter((finding) => finding.level === 'problem')
      // NHL '95 as it came has a team twice in its third draw; a league's placeholder teams ('-') have lines with no players.
      const asMade = /2on2/.test(path) || rom.game.edition === 95 ? ['Playoff draws'] : []
      if (rom.game.edition === 95) asMade.push(...rom.teams.filter((team) => team.names[0] === '-').map((team) => [team.names[0], team.names[2]].join(' ')))
      expect(problems.filter((finding) => !/ at both \w+ and \w+\./.test(finding.message) && !asMade.includes(finding.where))).toEqual([])
      await expect(entry(page, /Check ROM/)).toHaveText(problems.length > 0 ? `Check ROM (${problems.length})` : 'Check ROM')
      await expect(rows(page, 'Goalies').first()).toBeVisible()
      const shot = `test-results/shots/hack_${n + 1}_${rom.game.title.replace(/[^A-Za-z0-9]+/g, '_')}`
      await shoot(page, { path: `${shot}.png` })

      // The last team, and each page in the list that is not a team's.
      await teamList(page).selectOption({ value: String(rom.teams.length - 1) })
      await expect(rows(page, 'Skaters').first()).toBeVisible()
      const pages = pageEntries(page)
      for (let i = 0; i < (await pages.count()); i++) {
        await pages.nth(i).click()
        await expect(page.locator('main h2').first()).toBeVisible()
        if ((await pages.nth(i).textContent()) === 'League') await shoot(page, { path: `${shot}_league.png` })
      }
      if (!snes && rom.graphicsSupported) {
        await page.locator('nav').getByRole('button', { name: 'Teams', exact: true }).click()
        await teamList(page).selectOption({ value: '0' })
        await page.locator('h2', { hasText: 'Logos and banners' }).scrollIntoViewIfNeeded()
        await shoot(page, { path: `${shot}_pictures.png` })
      }

      // An edit, and the ROM still downloads and opens with it. An SNES ROM, or
      // one with no room to spare (NHL '95 as it came), keeps the name's length.
      await page.locator('nav').getByRole('button', { name: 'Teams', exact: true }).click()
      await teamList(page).selectOption({ value: '0' })
      const length = (await nameOf(rows(page, 'Skaters').first()).inputValue()).length
      const sameLength = snes || rom.teams.every((team) => team.freeBytes === 0)
      const name = sameLength ? 'Test Player'.padEnd(length, 'x').slice(0, length) : 'Test Player'
      await nameOf(rows(page, 'Skaters').first()).fill(name)
      const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
      const again = readRom(new Uint8Array(readFileSync(await download.path())))
      expect(again.teams[0].players.some((player) => player.name === name)).toBe(true)
      expect(again.teams.slice(1).map((team) => team.players)).toEqual(rom.teams.slice(1).map((team) => team.players))
      expect(errors).toEqual([])
    })
  })
})

// The same site at the widths of a phone, a tablet and a laptop (a wider window
// has the laptop's layout, with more room). On none of them may the page itself
// scroll sideways, or a page of the original game go wrong.
const WIDTHS = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'laptop', width: 1280, height: 720 },
]

test.describe('at different window widths', () => {
  test.skip(!hasRom, 'needs ../nhl94.bin')

  for (const size of WIDTHS) {
    test(`every page fits a ${size.name}`, async ({ page }) => {
      const errors = watchErrors(page)
      await page.setViewportSize({ width: size.width, height: size.height })
      await page.goto('/')
      await romPicker(page).setInputFiles(romPath)
      const narrow = size.width <= 820
      const fits = async (what: string) => {
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, `${what} on a ${size.name} scrolls sideways`).toBeLessThanOrEqual(0)
      }
      const openList = async () => {
        if (narrow) await page.locator('.nav-toggle').click()
      }

      await expect(page.locator(narrow ? '.card' : 'tbody tr').first()).toBeVisible()
      await fits('A team')
      await shoot(page, { path: `test-results/shots/width-${size.name}-team.png` })

      const count = await pageEntries(page).count()
      for (let i = 0; i < count; i++) {
        await openList()
        const button = pageEntries(page).nth(i)
        const name = (await button.textContent()) ?? ''
        await button.click()
        await expect(page.locator('main h2').first()).toBeVisible()
        await fits(name)
        if (/^(Trade|League|Game settings)/.test(name)) {
          await shoot(page, { path: `test-results/shots/width-${size.name}-${name.split(' ')[0].toLowerCase()}.png` })
        }
      }
      // The nav is out of the way on a narrow window until asked for, and always there on a wide one.
      if (narrow) await expect(page.locator('nav')).toBeHidden()
      else await expect(page.locator('nav')).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  test('a phone edits a roster with cards, and reaches everything from the folded bars', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/')
    await romPicker(page).setInputFiles(romPath)

    // The bar at the top names the page and opens the list of teams.
    const toggle = page.locator('.nav-toggle')
    await expect(toggle).toContainText('Anaheim Mighty Ducks')
    await expect(page.locator('nav')).toBeHidden()
    await toggle.click()
    await expect(page.locator('nav')).toBeVisible()
    await team(page, 'Boston Bruins').click()
    await expect(page.locator('nav')).toBeHidden()
    await expect(toggle).toContainText('Boston Bruins')
    // Tapping outside the list shuts it.
    await toggle.click()
    await page.locator('.backdrop').click({ position: { x: 370, y: 400 } })
    await expect(page.locator('nav')).toBeHidden()

    // Players are cards: a line each, opened to edit.
    const skaters = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Skaters', exact: true }) })
    const card = skaters.locator('.card').first()
    await expect(skaters.locator('table')).toHaveCount(0)
    await expect(skaters.locator('.card')).toHaveCount(23)
    await expect(card.locator('.card-body')).toHaveCount(0)
    const name = await card.locator('input.name').inputValue()
    await card.locator('.card-toggle').click()
    await expect(card.locator('.card-body label')).toHaveCount(15) // the number and fourteen attributes
    await shoot(page, { path: 'test-results/shots/width-phone-card.png' })

    const speed = card.getByLabel(`Speed of ${name}`)
    await speed.selectOption({ index: 0 })
    await card.locator('input.name').fill('Phone Edit')
    await card.locator('input.num').fill('77')
    await expect(page.getByLabel('Speed of Phone Edit')).toHaveValue('0')
    // Moving a player down takes their card with them.
    await card.getByRole('button', { name: '↓' }).click()
    await expect(skaters.locator('.card').nth(1).locator('input.name')).toHaveValue('Phone Edit')

    // Lines are cards too, one position to a row.
    const lines = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) })
    await expect(lines.locator('table')).toHaveCount(0)
    await expect(lines.locator('.card')).toHaveCount(8)
    await expect(lines.locator('.card').first().locator('select')).toHaveCount(7)
    await lines.locator('.card').first().scrollIntoViewIfNeeded()
    await shoot(page, { path: 'test-results/shots/width-phone-lines.png' })

    // The less used buttons are behind More; downloading is always in reach.
    await expect(page.getByRole('button', { name: 'Download patch' })).toBeHidden()
    await expect(page.getByRole('button', { name: 'Download ROM' })).toBeVisible()
    await page.locator('.more-toggle').click()
    await expect(page.getByRole('button', { name: 'Download patch' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Add 934 bytes of roster space/ })).toBeVisible()
    await shoot(page, { path: 'test-results/shots/width-phone-more.png' })
    await page.locator('.more-toggle').click()

    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const rom = readRom(new Uint8Array(readFileSync(await download.path())))
    const edited = rom.teams[1].players.find((player) => player.name === 'Phone Edit')
    expect(edited?.jersey).toBe(0x77)
    expect(edited?.attributes[2]).toBe(0)
  })

  test('turning a tablet switches between the table and the cards without losing work', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 })
    await page.goto('/')
    await romPicker(page).setInputFiles(romPath)
    await nameOf(rows(page, 'Skaters').first()).fill('Turned Over')
    await page.setViewportSize({ width: 768, height: 1024 })
    const skaters = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Skaters', exact: true }) })
    await expect(skaters.locator('.card').first().locator('input.name')).toHaveValue('Turned Over')
    await page.setViewportSize({ width: 1024, height: 768 })
    await expect(nameOf(rows(page, 'Skaters').first())).toHaveValue('Turned Over')
  })
})

// A 32-team SNES build, with score box logos.
const snes32Path = resolve(process.cwd(), '..', 'nhl94_2026.sfc')

test.describe('with a 32-team SNES build', () => {
  test.skip(!existsSync(snes32Path), 'needs ../nhl94_2026.sfc')

  test('replaces a score logo, shows the letters instead, and gives one back', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snes32Path)
    await team(page, 'Boston Bruins').click()
    // Its maker is credited, with a link to its forum post.
    await expect(page.getByRole('link', { name: "McMarkis's post on the NHL94 forum" })).toHaveAttribute('href', /forum\.nhl94\.com.*40498/)
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Score logo' }) })
    await expect(section.locator('canvas.preview')).toBeVisible()
    await shoot(section, { path: 'test-results/shots/score-logo.png' })
    const exported = await downloadFrom(page, section.getByRole('button', { name: 'Export PNG' }))
    expect(exported.suggestedFilename()).toBe('Boston_Bruins_score_logo.png')
    const png = readFileSync(await exported.path())
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([24, 16])

    await team(page, 'Buffalo Sabres').click()
    await section.getByLabel('Import score logo').setInputFiles({ name: 'boston.png', mimeType: 'image/png', buffer: png })
    await expect(section.getByText('Score logo replaced.')).toBeVisible()
    await section.getByRole('button', { name: "Show Buffalo's letters instead" }).click()
    await expect(section.getByText(/now shows its letters.* in the score box; every other team keeps its logo/)).toBeVisible()
    await expect(section.locator('canvas.preview')).toBeHidden()
    await section.getByRole('button', { name: 'Give Buffalo a score logo' }).click()
    await expect(section.getByText('has a score logo again, made from its team logo')).toBeVisible()
    await expect(section.locator('canvas.preview')).toBeVisible()
    await section.getByRole('button', { name: 'Draw…' }).click()
    await expect(section.getByRole('heading', { name: 'Drawing the score logo' })).toBeVisible()
  })
})

// The original SNES game, named NHL94.smc, in the folder above the project.
const snesPath = resolve(process.cwd(), '..', 'NHL94.smc')

test.describe('with the SNES game', () => {
  test.skip(!existsSync(snesPath), 'needs ../NHL94.smc')

  test('exports the rink and puts it back in', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Rink colours' }) })
    const png = await downloadFrom(page, section.getByRole('button', { name: 'Export as PNG' }))
    expect(png.suggestedFilename()).toBe('rink.png')
    await section.getByLabel('Import a rink picture').setInputFiles(await png.path())
    await expect(section.getByText(/^The rink is now the picture: it takes \d+ of the \d+ squares/)).toBeVisible()
  })

  test('edits the pause side view below the rink here: a stroke goes in', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Rink colours' }) })
    await section.getByRole('button', { name: 'Edit the pause side view…' }).click()
    const editor = section.getByRole('group', { name: 'Draw the pause side view' })
    await editor.getByLabel('Zoom').selectOption('2')
    const count = async () => Number(/It takes (\d+)/.exec((await editor.getByText(/^It takes \d+ of the/).textContent()) ?? '')![1])
    const before = await count()
    await editor.getByRole('button', { name: 'Row 0 colour 3', exact: true }).click()
    await editor.getByRole('button', { name: 'Filled rectangle' }).click()
    const canvas = editor.getByLabel('Pause side view, drawn large')
    await canvas.evaluate((c: HTMLCanvasElement) => c.scrollIntoView({ block: 'start' }))
    const box = (await canvas.boundingBox())!
    const at = (x: number, y: number) => [box.x + ((x + 0.5) * box.width) / 384, box.y + ((y + 0.5) * box.height) / 224] as const
    // A small block on the side view's boards (the crowd's moving squares above them stay as they are): new squares.
    await page.mouse.move(...at(40, 152))
    await page.mouse.down()
    await page.mouse.move(...at(61, 165), { steps: 4 })
    await page.mouse.up()
    await expect.poll(count).toBeGreaterThan(before)
  })

  test("dresses each home team's crowd in its banner colours, and puts the crowd's own back", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Rink colours').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: "Each home team's crowd colours" }) })
    await section.getByRole('button', { name: "From each team's banner colours" }).click()
    await expect(section.getByText("Every team's crowd now wears its banner's two colours.", { exact: false })).toBeVisible()
    const row = section.locator('tr').filter({ hasText: 'Boston Bruins' })
    await row.getByRole('button', { name: "The crowd's own" }).first().click()
    await expect(row.getByText("the crowd's own", { exact: true })).toHaveCount(1)
    await section.getByRole('button', { name: "Every team the crowd's own" }).click()
    await expect(section.getByRole('button', { name: "Every team the crowd's own" })).toHaveCount(0)
  })

  test('exports the Game Setup background, puts it back in, and puts the original back', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Game settings').click()
    await page.getByRole('tab', { name: 'Pictures' }).click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Main menu background' }) })
    await expect(section.getByText('The picture this ROM was opened with.')).toBeVisible()
    const png = await downloadFrom(page, section.getByRole('button', { name: 'Export as PNG' }))
    expect(png.suggestedFilename()).toBe('main_menu_background.png')
    await section.getByLabel('Import a Game Setup background').setInputFiles(await png.path())
    await expect(section.getByText(/ is now the Game Setup background\. It takes \d+ of the 407 squares/)).toBeVisible()
    await section.getByRole('button', { name: 'Put back the original' }).click()
    await expect(section.getByText('The picture this ROM was opened with.')).toBeVisible()
  })

  test("plays SNES music in the music editor as it would go in, on the game's own instruments", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Music').click()
    const music = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Game music' }) })
    await music.locator('tbody tr').filter({ hasText: 'Playoff music' }).getByRole('button', { name: 'Edit…' }).click()
    const editor = music.locator('.music-editor')
    await editor.getByRole('button', { name: 'Play' }).click()
    await expect(editor.locator('.song-controls')).toHaveAttribute('data-sound', 'real')
    await editor.getByRole('button', { name: 'Stop' }).first().click()
    const songs = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Organ songs' }) })
    await songs.locator('tbody tr').first().getByRole('button', { name: 'Edit…' }).click()
    const organ = songs.locator('.music-editor')
    await organ.getByRole('button', { name: 'Play' }).click()
    await expect(organ.locator('.song-controls')).toHaveAttribute('data-sound', 'real')
  })

  test('replaces the SNES playoff and title music with MIDI files, growing the ROM for the title, and puts them back', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Music').click()
    const music = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Game music' }) })
    await expect(music.getByText(/Tested in the game by the NHL94 Match Viewer project\./).first()).toBeVisible()
    const playoff = music.locator('tbody tr').filter({ hasText: 'Playoff music' })
    const midi = await downloadFrom(page, playoff.getByRole('button', { name: 'Export MIDI' }))
    // Its own MIDI file: each part first on the instrument its name says, the drums on the game's drums.
    await music.getByLabel('Replace the playoff music').setInputFiles(await midi.path())
    await expect(music.getByText(/^Replacing the playoff music with/)).toBeVisible()
    await expect(music.getByLabel('Part on MIDI channel 10')).toHaveValue('drums')
    const bass = music.locator('.notice tbody tr').filter({ has: page.locator('option:checked', { hasText: /^Bass/ }) })
    await expect(bass).toHaveCount(1)
    await expect(music.getByLabel('Part on MIDI channel 1', { exact: true }).locator('option:checked')).toHaveText('Chugging guitar (left)')
    await expect(music.getByLabel('Part on MIDI channel 2', { exact: true }).locator('option:checked')).toHaveText('Chugging guitar (right)')
    await music.getByLabel('Part on MIDI channel 2', { exact: true }).selectOption({ label: 'Left out' })
    await music.getByRole('button', { name: 'Put it in' }).click()
    await expect(music.getByText(/^The playoff music is now "Playoff music", 0:28 long, playing again from 0:02 \(the file's loop marker\) when it ends\. Not as in the file: \d+ notes of the parts left out/)).toBeVisible()
    const replaced = music.locator('tbody tr').filter({ hasText: 'Playoff music (in place of the playoff music)' })
    await expect(replaced).toHaveCount(1)
    // Play plays the new piece on the game's own instruments.
    await replaced.getByRole('button', { name: 'Play' }).click()
    await expect(music.locator('.song-controls')).toHaveAttribute('data-sound', 'real')
    await replaced.getByRole('button', { name: 'Stop' }).click()
    // The title music is too long for the original game's free room: the ROM grows to 2 MB for it, and it says so.
    const title = await downloadFrom(page, music.locator('tbody tr').filter({ hasText: 'Title music' }).getByRole('button', { name: 'Export MIDI' }))
    await music.getByLabel('Replace the title music').setInputFiles(await title.path())
    await music.getByRole('button', { name: 'Put it in' }).click()
    await expect(music.getByText(/^The title music is now "[^"]+", \d:\d\d long, playing again from the start when it ends\..* The ROM grew to 2 MB to make room for it\. Undo takes it back\.$/)).toBeVisible()
    await entry(page, /^Changes/).click()
    await expect(page.getByText('Playoff music: "Playoff music", from a MIDI file.')).toBeVisible()
    await entry(page, 'Music').click()
    await replaced.getByRole('button', { name: 'Put back the original' }).click()
    await expect(music.getByText("The playoff music is the game's own again. Undo takes it back.")).toBeVisible()
    await music.locator('tbody tr').filter({ hasText: '(in place of the title music)' }).getByRole('button', { name: 'Put back the original' }).click()
    await expect(music.getByText("The title music is the game's own again. Undo takes it back.")).toBeVisible()
    await expect(music.getByRole('button', { name: 'Put back the original' })).toHaveCount(0)
  })

  test("takes another SNES ROM's hacks", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    const main = page.locator('main')
    await entry(page, 'Hacks').click()
    const league = applySnesHacks(readRom(new Uint8Array(readFileSync(snesPath))), { hotColdFix: true, faceoffFix: true })
    await main.getByLabel('Copy hacks from another ROM').setInputFiles({ name: 'league.smc', mimeType: 'application/octet-stream', buffer: Buffer.from(buildRom(league)) })
    await expect(main.locator('.outcome li')).toHaveText(['Hot and cold bug fix: off to on.', 'Faceoffs on the dots: off to on.'])
    await expect(main.getByLabel('Faceoffs on the dots')).toHaveValue('on')
    // A Genesis ROM is not taken (when ../nhl94.bin is there to try).
    if (hasRom) {
      await main.getByLabel('Copy hacks from another ROM').setInputFiles(romPath)
      await expect(main.getByText(/is NHL 94.*not an SNES ROM/)).toBeVisible()
    }

    // The recommended fixes leave the faceoff spot fix as it was set.
    await main.getByRole('button', { name: 'Set back to what the ROM has' }).click()
    await main.getByRole('button', { name: 'Turn on the recommended fixes' }).click()
    // Nor the hot and cold and Y button fixes, which leagues may not want.
    await expect(main.locator('.outcome li')).toHaveText([
      'Power play and penalty kill fix: off to on.',
      // Not a fix, but recommended for every league (the commissioner's choice).
      'Defence control on: off to on.',
      'Skip the EA intro: off to on.',
      'Skip the flying pucks intro: off to on.',
      'Penalty shot fixes: off to on.',
      'Extra attacker fix: off to on.',
      'Comeback bonus fix: off to on.',
      "Computer forwards' awareness fix: off to on.",
      'Second-assist bug fix: off to on.',
      'Count stick deflections as shots: off to on.',
      'Bodycheck counts for each player: off to on.',
      'Bodychecks in Player Stats: off to on.',
      'Regained-puck assist fix: off to on.',
      'Goalie poke check reaches the ice: off to on.',
      'No icing within the crease: off to on.',
      'B-checks with penalties off: off to on.',
      'One-timer that never fires fix: off to on.',
      'Shot that never fires fix: off to on.',
      'B button while checking or bursting fix: off to on.',
      'L and R defenceman pick while busy fix: off to on.',
      'Return from the penalty box fix: off to on.',
      // The commissioner's additions of 2026-12-16; the three stars for the menu's line changes, off here.
      'Giveaways and takeaways for each player: off to on.',
      'Giveaways and takeaways in Player Stats: off to on.',
      'Blocked shots for each player: off to on.',
      'Blocked shots in Game Stats: off to on.',
      'Blocked shots in Player Stats: off to on.',
      'Line Changes kept after a shootout: off to on.',
      "Three stars: the original game's to improved, for line changes off.",
      'Penalty freeze fix: off to on.',
      'Stars fix for teams of 26: off to on.',
      // Not a fix either, but the commissioner's choice for every league (2026-12-08).
      'Timeouts rest both teams: off to on.',
    ])
    await main.getByRole('button', { name: 'Apply', exact: true }).click()
    await main.getByRole('button', { name: "Copy this ROM's hacks for Discord" }).click()
    // Explained, the list takes more than one Discord message.
    const snesMessages = main.locator('textarea.discord-text')
    await expect(snesMessages.first()).toHaveValue(/^\*\*Hacks in NHL94\*\* \(NHL '94 for the SNES\)\n.*\n\n__Fixes__\n- \*\*Power play and penalty kill fix\*\*: /)
    const snesTexts = await snesMessages.evaluateAll((areas) => areas.map((area) => (area as HTMLTextAreaElement).value))
    for (const text of snesTexts) expect(text.length).toBeLessThanOrEqual(2000)
    expect(snesTexts.join('\n')).toMatch(/- \*\*Second-assist bug fix\*\*: .*\n(.*\n)*- \*\*Regained-puck assist fix\*\*: /)
    await main.getByLabel('explain each hack').uncheck()
    await expect(main.getByLabel("This ROM's hacks for Discord")).toHaveValue(
      [
        '**Hacks in NHL94**',
        '- **Power play and penalty kill fix**',
        '- **Comeback bonus fix**',
        '- **Penalty shot fixes**',
        '- **Extra attacker fix**',
        "- **Computer forwards' awareness fix**",
        '- **One-timer that never fires fix**',
        '- **Shot that never fires fix**',
        '- **B button while checking or bursting fix**',
        '- **L and R defenceman pick while busy fix**',
        '- **Return from the penalty box fix**',
        '- **Second-assist bug fix**',
        '- **Regained-puck assist fix**',
        '- **Penalty freeze fix**',
        '- **Stars fix for teams of 26**',
        '- **Count stick deflections as shots**',
        '- **Bodycheck counts for each player**',
        '- **Bodychecks in Player Stats**',
        '- **Giveaways and takeaways for each player**',
        '- **Giveaways and takeaways in Player Stats**',
        '- **Blocked shots for each player**',
        '- **Blocked shots in Game Stats**',
        '- **Blocked shots in Player Stats**',
        '- **Three stars**: improved, for line changes off',
        '- **B-checks with penalties off**',
        '- **No icing within the crease**',
        '- **Timeouts rest both teams**',
        '- **Goalie poke check reaches the ice**',
        '- **Defence control on**',
        '- **Line Changes kept after a shootout**',
        '- **Skip the EA intro**',
        '- **Skip the flying pucks intro**',
      ].join('\n'),
    )
    const sheet = readFileSync(await (await downloadFrom(page, main.getByRole('button', { name: 'Download hack sheet' }))).path(), 'utf8')
    expect(sheet).toContain("NHL '94 for the SNES.")
    expect(sheet).toContain("<dt>Extra attacker fix</dt><dd>In Edit Lines, picking a line's extra attacker")
  })

  test('keeps SNES hack choices not applied while other pages show, says so, and asks before a download', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Hacks').click()
    const rom = await guardsHackChoice(page, page.locator('main').getByLabel('Hot and cold bug fix'), 'on')
    expect(detectSnesHacks(new Uint8Array(rom)).choices.hotColdFix).toBe(true)
  })

  test('puts in any skater at any position, which the line editor then allows, and when the computer pulls its goalie', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    const main = page.locator('main')
    await team(page, 'Boston Bruins').click()
    const lines = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Lines', exact: true }) })
    const ld = lines.locator('tbody tr').first().locator('select').nth(1)
    const skaters = await rows(page, 'Skaters').count()
    expect(await ld.locator('option').count()).toBeLessThan(skaters)
    // The penalty-kill lines' RW, hidden in the game's Edit Lines, is the short-handed extra skater.
    await expect(lines.getByLabel('RW on line PK1')).toHaveClass('hidden-slot')
    await expect(lines.getByLabel('RW on line PK1')).toHaveAttribute('title', /pulls its goalie while short-handed/)
    await expect(lines.getByLabel('RW on line Sc1')).not.toHaveClass('hidden-slot')

    // Any skater at any position turns the extra attacker fix on with it; max boost turns the hot and cold fix off.
    await entry(page, 'Hacks').click()
    await main.getByLabel('Hot and cold bug fix').selectOption('on')
    await main.getByLabel('Any skater at any position in Edit Lines').selectOption('on')
    await expect(main.getByLabel('Extra attacker fix')).toHaveValue('on')
    await main.getByLabel('Show hot/cold-boosted ratings in Edit Lines').selectOption('on')
    await expect(main.getByLabel('Hot and cold bug fix')).toHaveValue('off')
    await main.getByLabel('Pull the goalie with L+R').selectOption('on')
    await main.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(main.getByText(/^Done: 4 changes/)).toBeVisible()

    await team(page, 'Boston Bruins').click()
    await expect(ld.locator('option')).toHaveCount(skaters)

    await entry(page, 'Game settings').click()
    await expect(main.getByRole('heading', { name: 'Computer pulls its goalie' })).toBeVisible()
    await expect(main.getByLabel('Most goals behind to pull the goalie')).toHaveValue('2')
    await main.getByLabel('Most goals behind to pull the goalie').fill('3')
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const again = readRom(new Uint8Array(readFileSync(await download.path())))
    expect(again.settings.cpuPullGoalie).toEqual({ goalsUnder: 4, secondsUnder: 61 })
    const hacks = detectSnesHacks(again.bytes).choices
    expect([hacks.forwardsAndDefence, hacks.extraAttackerFix, hacks.showMaxBoost, hacks.hotColdFix, hacks.manualPullGoalie]).toEqual([true, true, true, false, true])
  })

  test("sets an SNES team's organ songs, named by their data, and downloads them", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const goal = page.getByLabel('Organ song: Home goal')
    await expect(goal.locator('option:checked')).toHaveText('Random')
    await goal.selectOption({ label: 'Brass Bonanza' })
    // Play plays it on the game's own organ.
    await page.getByRole('button', { name: 'Play the song: Home goal' }).click()
    await expect(page.locator('.song-controls')).toHaveAttribute('data-sound', 'real')
    await page.getByRole('button', { name: 'Stop the song: Home goal' }).click()
    await expect(page.locator('.song-controls')).toHaveCount(0)
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const rom = readRom(new Uint8Array(readFileSync(await download.path())))
    expect(rom.teams[1].snesSongs![3]).not.toBe(0xffffffff)
  })

  test("edits Ron Barr's scouting report text and downloads it", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Game settings').click()
    const greeting = page.getByLabel('First: the greeting', { exact: true })
    await expect(greeting).toHaveValue("Hi, I'm Ron Barr for EA Sports.")
    await expect(page.getByText('447 of 701 letters used.', { exact: true })).toBeVisible()
    // A label that is not a stand-in is a problem until put right.
    await greeting.fill("Hi, I'm Ace, with {home goalkeeper}.")
    await expect(page.getByText('{home goalkeeper} is not one of the stand-ins.')).toBeVisible()
    await greeting.fill("Hi, I'm Ace for NHL94.com, with {home name} tonight.")
    await page.getByText('Preview, with example names').click()
    await expect(page.locator('pre.scouting-preview')).toContainText('Montreal Canadiens')
    await shoot(page.locator('#scouting'), { path: 'test-results/shots/scouting.png' })
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const rom = readRom(new Uint8Array(readFileSync(await download.path())))
    expect(rom.settings.scouting!.lines[1].text).toBe("Hi, I'm Ace for NHL94.com, with {home name} tonight.")
    expect(rom.settings.scouting!.lines[0].text).toMatch(/^Welcome to a sold out/)
  })

  test('edits the title screen credits, a box for each title, and downloads them', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Game settings').click()
    const first = page.getByLabel('Credits title 1', { exact: true })
    await expect(first).toHaveValue('DESIGN ADAPTED BY\nMICHAEL BROOK')
    await expect(page.getByText('916 of 949 bytes used.', { exact: true })).toBeVisible()
    // Typed in lower case, shown and stored as the game's capitals; a letter it lacks is left out.
    await first.fill('League made by\nOur Commish!')
    await expect(first).toHaveValue('LEAGUE MADE BY\nOUR COMMISH')
    // A title alone is not enough.
    await first.fill('LEAGUE MADE BY')
    await expect(page.getByText(/Every title needs a name under it/)).toBeVisible()
    await first.fill('LEAGUE MADE BY\nOUR COMMISH')
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const rom = readRom(new Uint8Array(readFileSync(await download.path())))
    expect(rom.settings.credits!.pages[0]).toEqual(['LEAGUE MADE BY', 'OUR COMMISH'])
    expect(rom.settings.credits!.pages[1][0]).toBe('PROGRAMMING')
  })

  test('edits a roster, the overall shown and a colour, and downloads the ROM', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    // Picture files holds its player photos.
    await expect(teamList(page).locator('option')).toHaveCount(28)
  await expect(pageEntries(page)).toHaveCount(22)
    await expect(entry(page, 'Picture files')).toHaveCount(1)
    await expect(page.getByText('This ROM is NHL 94 for the SNES.')).toBeVisible()

    await team(page, 'Boston Bruins').click()
    await nameOf(rows(page, 'Skaters').first()).fill('Snes Edit')
    await page.getByLabel('Overall shown').fill('88')
    const home = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Home colours' }) })
    await expect(home.locator('canvas.preview')).toHaveCount(3)
    await shoot(home, { path: 'test-results/shots/snes-colours.png' })
    await home.locator('.swatch[title^="Jersey and helmet"]').click()
    await home.getByLabel(/^Red/).fill('31')
    // The main menu's starting choices.
    await entry(page, 'Game settings').click()
    await expect(page.locator('main h2')).toHaveText(['Main menu starting choices', 'Clock', 'Playoff draws', "Ron Barr's matchup screen text", 'Title screen credits', 'Rule messages', 'Announcer picture', 'Main menu background'])
    await entry(page, 'Music').click()
    const music = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Game music' }) })
    await expect(music.locator('tbody tr')).toHaveCount(3)
    const menuMusic = await downloadFrom(page, music.locator('tr').filter({ hasText: 'Menu music' }).getByRole('button', { name: 'Export MIDI' }))
    expect(menuMusic.suggestedFilename()).toBe('menu_music.mid')
    // Play plays the piece on the game's own samples and instruments, and Stop stops it.
    const menuRow = music.locator('tr').filter({ hasText: 'Menu music' })
    await menuRow.getByRole('button', { name: 'Play' }).click()
    await expect(music.locator('.song-controls')).toContainText('Playing Menu music')
    await expect(music.locator('.song-controls')).toHaveAttribute('data-sound', 'real')
    await expect(music.locator('.song-controls')).toContainText(/\d:\d\d \/ 1:09/)
    await menuRow.getByRole('button', { name: 'Stop' }).click()
    await expect(music.locator('.song-controls')).toHaveCount(0)
    await entry(page, 'Game settings').click()
    const choice = (caption: string) => page.locator('tr').filter({ hasText: caption }).locator('select')
    await choice('Home').selectOption({ label: 'Boston Bruins' })
    await choice('Line Changes').selectOption({ label: 'Automatic' })
    await choice('Goalie').selectOption({ label: 'Manual' })
    // A league of 20: the menu offers the first 20 teams, and the playoff draws are made of them.
    await page.getByLabel('Teams in the menu').fill('20')
    await expect(choice('Home').locator('option')).toHaveCount(20)
    await page.getByRole('button', { name: "Fill the draws with the league's teams" }).click()
    await expect(page.getByText('Every draw now has only the first 20 teams.')).toBeVisible()
    await shoot(page, { path: 'test-results/shots/snes-settings.png', fullPage: true })
    // A rink colour, with the rink drawn from the ROM.
    await entry(page, 'Rink colours').click()
    await expect(page.getByLabel('Rink preview')).toBeVisible()
    const rink = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Rink', exact: true }) })
    await rink.locator('.swatch').nth(1).click()
    await rink.getByLabel(/^Red/).fill('3')
    await expect(rink.getByRole('button', { name: 'Reset rink colours' })).toBeEnabled()
    await shoot(page, { path: 'test-results/shots/snes-rink.png', fullPage: true })
    await entry(page, 'Hacks').click()
    await page.getByLabel('Hot and cold bug fix').selectOption('on')
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByText('Done: 1 change to the game.')).toBeVisible()
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    expect(download.suggestedFilename()).toMatch(/\.smc$/)
    const rom = readRom(new Uint8Array(readFileSync(await download.path())))
    expect(rom.game.platform).toBe('snes')
    expect(rom.teams[1].players.some((player) => player.name === 'Snes Edit')).toBe(true)
    expect(rom.teams[1].shownOverall).toBe(88)
    expect(rom.teams[1].palette[12] & 0x1f).toBe(31)
    expect(detectSnesHacks(rom.bytes).choices.hotColdFix).toBe(true)
    expect(rom.settings.menuTeams).toEqual({ offered: 20 })
    expect(rom.settings.playoffDraws.flat().every((t) => t < 20)).toBe(true)
    expect(rom.settings.menu.map((item) => item.value)).toEqual([0, 1, 10, 1, 0, 2, 1])
    expect(rom.rinkPalette[1] & 0x1f).toBe(3)
  })

  test("exports and imports every team's logos as picture files, and gives a team another's logos and colours", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    const main = page.locator('main')
    await entry(page, 'Picture files').click()
    const zip = new Uint8Array(readFileSync(await (await downloadFrom(page, main.getByRole('button', { name: 'Export all pictures' }))).path()))
    const files = await readZip(zip)
    const pictures = files.filter((f) => !f.name.startsWith('photos/'))
    expect(pictures.filter((f) => /^\d\d_.*_logo\.png$/.test(f.name))).toHaveLength(28)
    expect(pictures.map((f) => f.name)).toContain('02_Boston_Bruins_centre_ice.png')
    // Brought straight back in, nothing changes.
    await main.locator('input[type=file]').setInputFiles({ name: 'pictures.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) })
    await expect(main.getByText(`Replaced 0 pictures. ${files.length} files matched what was there already.`)).toBeVisible()

    // Boston's colours and logos copied to Buffalo.
    await team(page, 'Boston Bruins').click()
    const copy = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Copy to another team' }) })
    await copy.getByLabel('Team to copy colours and logos to').selectOption('2')
    await copy.getByRole('button', { name: 'Copy from Boston Bruins to' }).click()
    await expect(copy.getByText('Team logo copied.')).toBeVisible()
    const rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    const opened = readRom(new Uint8Array(readFileSync(snesPath)))
    const look = (project: typeof rom, t: number, kind: 'logo' | 'centreIce') => {
      const p = currentSnesPicture(project, t, kind)!
      return [Array.from(p.picture.pixels), p.palette.map((w) => w & 0x7fff)]
    }
    expect(look(rom, 2, 'logo')).toEqual(look(opened, 1, 'logo'))
    expect(rom.teams[2].palette).toEqual(opened.teams[1].palette)
    expect(look(rom, 1, 'logo')).toEqual(look(opened, 1, 'logo'))
    expect(look(rom, 3, 'logo')).toEqual(look(opened, 3, 'logo'))
  })

  test("changes the uniform colours a team's photos show, and resets them", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Anaheim Mighty Ducks').click()
    const photos = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Player photos' }) })
    const reset = photos.getByRole('button', { name: 'Reset uniform colours' })
    await expect(reset).toBeDisabled()
    const firstPhoto = photos.locator('.pictures canvas').first()
    const pixels = () => firstPhoto.evaluate((c: HTMLCanvasElement) => Array.from(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data))
    const before = await pixels()
    // Uniform colour 1, the teal, made red.
    await photos.locator('.swatch').nth(0).click()
    await photos.getByLabel(/^Red/).fill('31')
    await photos.getByLabel(/^Green/).fill('0')
    await photos.getByLabel(/^Blue/).fill('0')
    await expect(reset).toBeEnabled()
    await expect.poll(pixels).not.toEqual(before)
    const rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    const { snesPhotoPalette } = await import('../src/core/snesphotos')
    expect(snesPhotoPalette(rom, 0)[13] & 0x7fff).toBe(31)
    const opened = readRom(new Uint8Array(readFileSync(snesPath)))
    expect(snesPhotoPalette(rom, 1)).toEqual(snesPhotoPalette(opened, 1))
    await reset.click()
    await expect(reset).toBeDisabled()
    await expect.poll(pixels).toEqual(before)
  })

  test('exports an SNES organ song as MIDI and puts it in place of another, for the teams that have it', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await entry(page, 'Music').click()
    const songs = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Organ songs' }) })
    const brass = songs.locator('tr').filter({ hasText: /^Brass Bonanza/ })
    const midi = await downloadFrom(page, brass.getByRole('button', { name: 'Export MIDI' }))
    expect(midi.suggestedFilename()).toBe('Brass_Bonanza.mid')
    await songs.getByLabel('Replace Jaws Theme', { exact: true }).setInputFiles(await midi.path())
    await expect(songs.getByText(/^"Brass Bonanza" is now in place of Jaws Theme, \d:\d\d long, on the organ\./)).toBeVisible()
    await expect(songs.locator('tr').filter({ hasText: 'Brass Bonanza (in place of Jaws Theme)' })).toHaveCount(1)
    // The new song plays on the game's own organ, as the game's do.
    await songs.locator('tr').filter({ hasText: 'Brass Bonanza (in place of Jaws Theme)' }).getByRole('button', { name: 'Play' }).click()
    await expect(songs.locator('.song-controls')).toHaveAttribute('data-sound', 'real')
    await songs.getByRole('button', { name: 'Stop' }).last().click()
    await expect(songs.locator('.song-controls')).toHaveCount(0)
    await team(page, 'San Jose Sharks').click()
    const options = await page.locator('select[aria-label^="Organ song"]').first().locator('option').allTextContents()
    expect(options).toContain('Brass Bonanza')
    await entry(page, 'Music').click()
    await songs.locator('tr').filter({ hasText: 'Brass Bonanza (in place of Jaws Theme)' }).getByRole('button', { name: 'Put back the original' }).click()
    await expect(songs.getByText('Jaws Theme is back. Undo takes it back.')).toBeVisible()
  })

  test("changes a team's name banner colours and resets them", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const banner = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Name banner colours' }) })
    await expect(banner.locator('.swatch')).toHaveCount(14)
    // The banner itself, as the menus show it, changing as its colours do.
    const preview = banner.locator('canvas.preview')
    await expect(preview).toHaveCount(1)
    const pixels = () => preview.evaluate((c: HTMLCanvasElement) => Array.from(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data))
    const shown = await pixels()
    const reset = banner.getByRole('button', { name: 'Reset banner colours' })
    await expect(reset).toBeDisabled()
    // Colour 3, in the first run of shades (colours 0 and 1 are not offered).
    await banner.locator('.swatch').nth(1).click()
    await banner.getByLabel(/^Red/).fill('31')
    await expect(reset).toBeEnabled()
    await expect.poll(pixels).not.toEqual(shown)
    await shoot(banner, { path: 'test-results/shots/snes-banner-colours.png' })
    const opened = readRom(new Uint8Array(readFileSync(snesPath)))
    let rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    const before = snesBlockColours(opened, 1)!
    const after = snesBlockColours(rom, 1)!
    expect(after[3] & 0x1f).toBe(31)
    expect(after.filter((_, i) => i !== 3)).toEqual(before.filter((_, i) => i !== 3))
    // The other teams' are as they were.
    expect(opened.teams.map((_, t) => (t === 1 ? null : snesBlockColours(rom, t)))).toEqual(opened.teams.map((_, t) => (t === 1 ? null : snesBlockColours(opened, t))))
    await reset.click()
    await expect(reset).toBeDisabled()
    rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    expect(snesBlockColours(rom, 1)).toEqual(before)

    // Another team's banner for this one: its colours and the name on it.
    const detroit = opened.teams.findIndex((t) => t.names.join(' ').includes('Detroit'))
    await banner.getByLabel('Team whose banner to use').selectOption(String(detroit))
    await banner.getByRole('button', { name: 'Use the banner of' }).click()
    // Detroit is a letter longer than Boston, and retail's banner names have no room to spare: it fits as teams of one name share a copy.
    await expect(banner.getByText(/^This team's banner now has .*Detroit.*'s colours and reads Detroit\. Undo takes it back\.$/)).toBeVisible()
    rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    expect(snesBlockColours(rom, 1)!.slice(2)).toEqual(snesBlockColours(opened, detroit)!.slice(2))
    expect(rom.teams.map((t) => t.placeName)).toEqual(opened.teams.map((t, i) => (i === 1 ? 'Detroit' : t.placeName)))
    expect(snesBlockColours(rom, detroit)).toEqual(snesBlockColours(opened, detroit))
  })

  test('exports a team logo, imports another in its place, and downloads the ROM with it', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const logos = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Logos', exact: true }) })
    await expect(logos.locator('canvas.preview')).toHaveCount(2)
    await shoot(logos, { path: 'test-results/shots/snes-logos.png' })
    const exported = await downloadFrom(page, logos.getByRole('button', { name: 'Export PNG' }).first())
    expect(exported.suggestedFilename()).toBe('Boston_Bruins_logo.png')
    const png = readFileSync(await exported.path())

    await team(page, 'Anaheim Mighty Ducks').click()
    await logos.getByLabel('Import team logo').setInputFiles({ name: 'boston.png', mimeType: 'image/png', buffer: png })
    await expect(logos.getByText('Logo replaced.')).toBeVisible()
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const rom = readRom(new Uint8Array(readFileSync(await download.path())))
    const original = readRom(new Uint8Array(readFileSync(snesPath)))
    const [got, want] = [snesLogo(rom.bytes, 28, NO_SNES_PICTURE_EDITS, 0), snesLogo(original.bytes, 28, NO_SNES_PICTURE_EDITS, 1)]
    expect(Array.from(got.picture.pixels).map((p) => (p ? got.palette[p] & 0x7fff : -1))).toEqual(
      Array.from(want.picture.pixels).map((p) => (p ? want.palette[p] & 0x7fff : -1)),
    )
  })

  test('makes the white background of a logo saved by MS Paint see-through, or keeps it on request', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const logos = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Logos', exact: true }) })
    // A red disc on solid white, filling 56 by 56.
    const url = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 56
      const context = canvas.getContext('2d')!
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, 56, 56)
      context.fillStyle = '#c00000'
      context.beginPath()
      context.arc(28, 28, 20, 0, Math.PI * 2)
      context.fill()
      return canvas.toDataURL('image/png')
    })
    const file = { name: 'paint.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') }
    await logos.getByLabel('Import team logo').setInputFiles(file)
    await expect(logos.getByText(/Logo replaced\..*the white around the logo was made see-through/)).toBeVisible()
    const corner = () =>
      logos.locator('canvas.preview').first().evaluate((canvas: HTMLCanvasElement) => Array.from(canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data))
    await expect.poll(async () => (await corner())[3]).toBe(0)
    await logos.getByRole('button', { name: 'Import it with its background instead' }).click()
    await expect(logos.getByText(/Logo replaced\..*no see-through pixels, so the game will show the logo as a solid box/)).toBeVisible()
    await expect(logos.getByRole('button', { name: 'Import it with its background instead' })).toBeHidden()
    await expect.poll(async () => (await corner()).slice(0, 4)).toEqual([0xff, 0xff, 0xff, 0xff])
  })

  test('adds score logos to the original game, and takes them out again', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Score logo' }) })
    await section.getByRole('button', { name: 'Add score logos for every team' }).click()
    await expect(section.locator('canvas.preview')).toBeVisible()
    await expect(section.getByText("NOSE4Web added them to this ROM, using McMarkis's score logos")).toBeVisible()
    await shoot(section, { path: 'test-results/shots/score-logo-added.png' })
    // Downloaded and opened again, they are there.
    const rom = readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())
    await romPicker(page).setInputFiles({ name: 'logos.smc', mimeType: 'application/octet-stream', buffer: rom })
    await team(page, 'Boston Bruins').click()
    await expect(section.locator('canvas.preview')).toBeVisible()
    await section.getByRole('button', { name: 'Take score logos out of this ROM' }).click()
    await expect(section.getByRole('button', { name: 'Add score logos for every team' })).toBeVisible()
  })

  test("replaces a player's photo and swaps two players' photos", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Player photos' }) })
    const photos = section.locator('.picture')
    await expect(photos.first()).toBeVisible()
    await shoot(section, { path: 'test-results/shots/snes-photos.png' })
    const count = await photos.count()
    expect(count).toBeGreaterThan(20)
    const generic = photos.filter({ hasText: 'A generic picture' }).first()
    const name = (await generic.locator('strong').textContent())!.replace(/^G /, '')
    const url = await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 80
      const context = canvas.getContext('2d')!
      context.fillStyle = '#d0a080'
      context.fillRect(0, 0, 80, 80)
      context.fillStyle = '#202020'
      context.fillRect(20, 10, 40, 20)
      return canvas.toDataURL('image/png')
    })
    await section.getByLabel(`Import the photo of ${name}`).setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') })
    // It is shown first, in the game's colours: its plain edge see-through or not, and lighter or darker.
    const card = photos.filter({ has: page.locator('strong', { hasText: new RegExp(`^(G )?${name}$`) }) })
    const preview = card.getByRole('group', { name: `Preview of the photo of ${name}` })
    const shown = () => preview.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
    await expect(preview).toBeVisible()
    await expect(card.getByText('A generic picture')).toBeVisible()
    const looks = [await shown()]
    const changed = async () => {
      await expect.poll(async () => looks.includes(await shown())).toBe(false)
      looks.push(await shown())
    }
    await preview.getByLabel('Make the solid colour background see-through').uncheck()
    await changed()
    await preview.getByLabel(`Brightness of the photo of ${name}`).fill('-40')
    await changed()
    await shoot(section, { path: 'test-results/shots/snes-photo-preview.png' })
    await preview.getByLabel(`How to colour the photo of ${name}`).selectOption('Mixed dots')
    await changed()
    await preview.getByRole('button', { name: 'Cancel' }).click()
    await expect(preview).toBeHidden()
    await expect(card.getByText('A generic picture')).toBeVisible()
    await section.getByLabel(`Import the photo of ${name}`).setInputFiles({ name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') })
    await preview.getByLabel('Make the solid colour background see-through').uncheck()
    await preview.getByRole('button', { name: 'Use this photo' }).click()
    await expect(section.getByText(`Photo of ${name} replaced.`)).toBeVisible()
    await expect(preview).toBeHidden()
    await expect(card.getByText('A generic picture')).toBeHidden()
    const picture = () => card.locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())
    const mine = await picture()
    // Swapped with the first player, their photo moves there.
    const first = (await photos.first().locator('strong').textContent())!.replace(/^G /, '')
    await card.getByLabel(`Swap the photo of ${name} with`).selectOption({ label: `G ${first}` })
    await expect(section.getByText(`The photos of ${name} and ${first} swapped.`)).toBeVisible()
    await expect.poll(() => photos.first().locator('canvas').evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL())).toBe(mine)
  })

  test("draws a team logo and a centre ice logo, counting the logo's tiles", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const logos = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Logos', exact: true }) })
    await logos.locator('.picture').nth(0).getByRole('button', { name: 'Draw…' }).click()
    const editor = logos.getByRole('group', { name: 'Draw the team logo' })
    await expect(editor.getByText(/^Uses \d+ of the 36 squares a logo may have\. /)).toBeVisible()
    const canvas = editor.getByLabel('Team logo, drawn large')
    const dot = async (x: number, y: number) =>
      canvas.click({ position: { x: ((x + 0.5) * Number(await canvas.getAttribute('width'))) / 56, y: ((y + 0.5) * Number(await canvas.getAttribute('height'))) / 56 } })
    // Two dots in the middle of the logo, in colour 1.
    await editor.getByRole('button', { name: 'Colour 1', exact: true }).click()
    await dot(28, 28)
    await dot(29, 28)
    // A dot far out in a corner makes the logo bigger than the original game has room for, and is refused.
    await dot(0, 0)
    await expect(editor.getByRole('alert')).toContainText('Edit rejected:')
    // A colour of its own changed in the editor.
    await editor.locator('.swatch').nth(2).click()
    await editor.getByLabel(/^Red/).fill('31')
    await editor.getByRole('button', { name: 'Done drawing' }).click()

    await logos.locator('.picture').nth(1).getByRole('button', { name: 'Draw…' }).click()
    const ice = logos.getByRole('group', { name: 'Draw the centre ice logo' })
    await expect(ice.getByText('On the rink:')).toBeVisible()
    await expect(ice.getByText(/^Uses \d+ of the \d+ squares it may have\. /)).toBeVisible()
    const iceCanvas = ice.getByLabel('Centre ice logo, drawn large')
    await ice.getByRole('button', { name: 'Filled rectangle' }).click()
    await ice.getByRole('button', { name: 'Row 5 colour 1', exact: true }).click()
    await ice.getByLabel('Zoom').selectOption('8')
    await iceCanvas.scrollIntoViewIfNeeded()
    const iceBox = (await iceCanvas.boundingBox())!
    const width = Number(await iceCanvas.getAttribute('width')) / 8
    await page.mouse.move(iceBox.x + 2, iceBox.y + 2)
    await page.mouse.down()
    await page.mouse.move(iceBox.x + (iceBox.width * 7.5) / width, iceBox.y + (iceBox.width * 7.5) / width, { steps: 3 })
    await page.mouse.up()
    await shoot(logos, { path: 'test-results/shots/snes-draw.png' })

    const rom = readRom(new Uint8Array(readFileSync(await (await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))).path())))
    const logo = snesLogo(rom.bytes, 28, NO_SNES_PICTURE_EDITS, 1)
    expect([28, 29].map((x) => logo.picture.pixels[28 * 56 + x])).toEqual([1, 1])
    expect(logo.picture.pixels[0]).toBe(0)
    expect(logo.palette[3] & 0x1f).toBe(31) // the third of its own colours, colour 3
    const drawn = snesCentreIce(rom.bytes, 28, NO_SNES_PICTURE_EDITS, 1)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) expect(drawn.picture.pixels[y * drawn.picture.width + x]).toBe(81)
  })

  test("gives another team a team's logo and centre ice logo", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(snesPath)
    await team(page, 'Boston Bruins').click()
    const logos = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Logos', exact: true }) })
    await logos.getByLabel('Copy team logo to').selectOption({ label: 'Chicago Blackhawks' })
    await expect(logos.getByText('Logo copied to Chicago Blackhawks.')).toBeVisible()
    await logos.getByLabel('Copy centre ice logo to').selectOption({ label: 'Anaheim Mighty Ducks' })
    await expect(logos.getByText(/^Centre ice logo copied to Anaheim Mighty Ducks/)).toBeVisible()
    const download = await downloadFrom(page, page.getByRole('button', { name: 'Download ROM' }))
    const rom = readRom(new Uint8Array(readFileSync(await download.path())))
    const colours = (picture: { picture: { pixels: Uint8Array }; palette: number[] }) =>
      Array.from(picture.picture.pixels).map((p) => (p ? picture.palette[p] & 0x7fff : -1))
    const chicago = rom.teams.findIndex((t) => t.names[2] === 'Blackhawks')
    expect(colours(snesLogo(rom.bytes, 28, NO_SNES_PICTURE_EDITS, chicago))).toEqual(colours(snesLogo(rom.bytes, 28, NO_SNES_PICTURE_EDITS, 1)))
    expect(colours(snesCentreIce(rom.bytes, 28, NO_SNES_PICTURE_EDITS, 0))).toEqual(colours(snesCentreIce(rom.bytes, 28, NO_SNES_PICTURE_EDITS, 1)))
  })
})

// NHL '95, when your copy is at ../NHL95/NHL_95.bin.
const nhl95Path = resolve(process.cwd(), '..', 'NHL95', 'NHL_95.bin')
test.describe("with the NHL '95 ROM", () => {
  test.skip(!existsSync(nhl95Path), 'needs ../NHL95/NHL_95.bin')

  test('a number the page keeps lower than typed shows as kept: Forwards past the skaters there are', async ({ page }) => {
    // A league ROM with 10-player rosters: 2 goalies and 8 skaters.
    const league = (local.nhl95Roms ?? []).map((name) => resolve(process.cwd(), '..', name)).find((path) => existsSync(path))
    test.skip(!league, 'needs a league ROM named in local.json nhl95Roms')
    await page.goto('/')
    await romPicker(page).setInputFiles(league!)
    const forwards = page.getByLabel('Forwards')
    await forwards.click()
    await page.keyboard.type('15')
    await expect(forwards).toHaveValue('8')
    await page.keyboard.press('-')
    await expect(forwards).toHaveValue('7')
  })

  test("shows a team's logos and banners, exports the menu logo and takes it back in", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(nhl95Path)
    await team(page, 'Boston Bruins').click()
    const logo = page.locator('.picture').filter({ has: page.locator('strong', { hasText: /^Menu logo$/ }) })
    await expect(logo).toContainText('48 by 48')
    await expect(page.locator('.picture').filter({ has: page.locator('strong', { hasText: 'Centre ice logo' }) })).toContainText('48 by 32')
    await expect(page.locator('.picture').filter({ has: page.locator('strong', { hasText: /^Menu banner$/ }) })).toContainText('88 by 16')
    await expect(page.locator('.picture').filter({ has: page.locator('strong', { hasText: /^In-game banner$/ }) })).toContainText('88 by 16')
    await expect(page.locator('.picture').filter({ has: page.locator('strong', { hasText: /^Pause screen banner$/ }) })).toContainText('96 by 16')
    // NHL 94's lettering is not offered for NHL '95's banners; the menu banners' stripe colours are.
    await expect(page.getByRole('heading', { name: 'Banner lettering' })).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Menu banner colours' })).toBeVisible()
    await logo.scrollIntoViewIfNeeded()
    await shoot(page, { path: 'test-results/shots/nhl95-logo.png' })
    const png = await downloadFrom(page, logo.getByRole('button', { name: 'Export PNG' }))
    expect(png.suggestedFilename()).toBe('Boston_Bruins_menu_logo.png')
    // The same picture back in changes nothing visible but is taken as a replacement.
    const reset = logo.getByRole('button', { name: 'Reset picture' })
    await expect(reset).toBeDisabled()
    await logo.locator('input[type=file]').setInputFiles(await png.path())
    const section = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Logos and banners' }) })
    await expect(section.getByText('Menu logo replaced.')).toBeVisible()
    await expect(reset).toBeEnabled()
  })

  test("keeps NHL '95 hack choices not applied while other pages show, asks before a download, and opens the ROM again with the hack in", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(nhl95Path)
    await entry(page, 'Hacks').click()
    expect(detectNhl95Hacks(new Uint8Array(readFileSync(nhl95Path))).choices.passFix).toBe(false)
    const rom = await guardsHackChoice(page, page.locator('main').getByLabel('Pass direction fix'), 'on')
    expect(detectNhl95Hacks(new Uint8Array(rom)).choices.passFix).toBe(true)
    await romPicker(page).setInputFiles({ name: 'hacked.bin', mimeType: 'application/octet-stream', buffer: rom })
    await expect(page.locator('input.rom-name')).toHaveValue('hacked')
    await entry(page, 'Hacks').click()
    await expect(page.getByLabel('Pass direction fix')).toHaveValue('on')
    await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled()
  })

  test('sets the Fighting setting when the game starts, one of three, only with fighting on', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(nhl95Path)
    await entry(page, 'Hacks').click()
    const start = page.getByLabel('Fighting setting when the game starts')
    await expect(start).toBeDisabled()
    await expect(start.locator('option')).toHaveText(['Off', 'On', 'On - Arcade Mode'])
    await page.getByLabel('Fighting', { exact: true }).selectOption('on')
    await expect(start).toBeEnabled()
    await expect(start).toHaveValue('on')
    await start.selectOption('arcade')
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByText(/Done: 2 changes/)).toBeVisible()
    await expect(start).toHaveValue('arcade')
    // Fighting off puts it back to On, and greys it out.
    await page.getByLabel('Fighting', { exact: true }).selectOption('off')
    await expect(start).toHaveValue('on')
    await expect(start).toBeDisabled()
  })

  test('opens it, edits a player, and shows its game settings, without the NHL 94 additions', async ({ page }) => {
    const errors = watchErrors(page)
    await page.goto('/')
    await romPicker(page).setInputFiles(nhl95Path)
    await expect(page.locator('header')).toContainText("NHL '95")
    await team(page, 'Anaheim Mighty Ducks').click()
    await expect(page.getByText("This ROM is NHL '95.")).toBeVisible()
    const skater = rows(page, 'Skaters').first()
    await nameOf(skater).fill('Test Skater')
    await expect(nameOf(skater)).toHaveValue('Test Skater')
    await shoot(page, { path: 'test-results/shots/nhl95-team.png', fullPage: true })
    // The original game has no room: moving its teams to the unused half of the ROM gives some.
    await expect(page.locator('header')).toContainText('over the limit')
    await page.getByRole('button', { name: /Add 16384 bytes of roster space/ }).click()
    await expect(page.locator('header')).toContainText('16382 bytes free')
    // The uniform colours, labelled as NHL '95 uses them, with its own preview.
    await expect(page.locator('[title^="Goalie pads and mask (light)"]').first()).toBeAttached()
    await page.locator('h2', { hasText: 'Home colours' }).scrollIntoViewIfNeeded()
    await shoot(page, { path: 'test-results/shots/nhl95-colours.png' })
    await entry(page, 'Rink colours').click()
    await expect(page.locator('option', { hasText: 'Pause menu' })).toHaveCount(0)
    await expect(page.locator('canvas.preview')).toBeVisible()
    await shoot(page, { path: 'test-results/shots/nhl95-rink.png' })
    await entry(page, 'Game settings').click()
    await expect(page.getByText('Per. Length')).toBeVisible()
    await entry(page, 'Music').click()
    await expect(page.getByRole('heading', { name: 'Organ songs' })).toBeVisible()
    await shoot(page, { path: 'test-results/shots/nhl95-settings.png', fullPage: true })
    // Its own Hacks page, with the pass direction fix and none of the hacks made for NHL 94's code alone.
    await entry(page, 'Hacks').click()
    await expect(page.getByLabel('Weight bug and C-then-B fix')).toHaveCount(0)
    await page.getByLabel('Pass direction fix').selectOption('on')
    await expect(page.getByText('Pass direction fix: off to on')).toBeVisible()
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.getByText('Done: 1 change to the game.')).toBeVisible()
    // No recommended fixes for NHL '95; the Discord post and the hack sheet name the fix.
    await expect(page.getByRole('button', { name: 'Turn on the recommended fixes' })).toHaveCount(0)
    await page.getByRole('button', { name: "Copy this ROM's hacks for Discord" }).click()
    await expect(page.getByLabel("This ROM's hacks for Discord")).toHaveValue(/- \*\*Pass direction fix\*\*: Passes go to the teammate you're pointing at/)
    const sheet = await downloadFrom(page, page.getByRole('button', { name: 'Download hack sheet' }))
    expect(readFileSync(await sheet.path(), 'utf8')).toContain('<dt>Pass direction fix</dt>')
    await shoot(page, { path: 'test-results/shots/nhl95-hacks.png', fullPage: true })
    // A base weight for another era, from a season's year: the editor then reads weights by it.
    await page.getByLabel('Season year').fill('2000')
    await page.getByRole('button', { name: 'Use 144 pounds' }).click()
    await expect(page.getByLabel('Base weight')).toHaveValue('144')
    await expect(page.getByText("Every player's weight will be moved to the step nearest")).toBeVisible()
    await page.getByRole('button', { name: 'Apply', exact: true }).click()
    await expect(page.locator('header')).toContainText('base weight 144')
    await entry(page, /^Changes/).click()
    await expect(page.getByText('Pass direction fix: off to on.')).toBeVisible()
    expect(errors).toEqual([])
  })

  test('offers the most knockdowns can add only with a risk from them', async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(nhl95Path)
    await entry(page, 'Hacks').click()
    const cap = page.getByLabel('Most injury risk knockdowns can add')
    // With no risk from knockdowns its most is never written: the box waits for the risk.
    await expect(cap).toBeDisabled()
    await expect(page.getByText('Set the risk above first.')).toBeVisible()
    await page.getByRole('button', { name: 'Use the recommended 5 and 25' }).click()
    await expect(cap).toBeEnabled()
    await cap.fill('30')
    await expect(page.getByText('Most injury risk knockdowns can add: 10 to 30.')).toBeVisible()
    // The risk back to 0: the most goes back too, and nothing is left to apply.
    await page.getByLabel('Injury risk added by each knockdown').fill('0')
    await expect(cap).toBeDisabled()
    await expect(cap).toHaveValue('10')
    await expect(page.getByText('Most injury risk knockdowns can add:')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Apply', exact: true })).toBeDisabled()
  })

  test("lists its 36 organ songs, replaces one with another's MIDI file, and a team page chooses six", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(nhl95Path)
    await entry(page, 'Music').click()
    const songs = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Organ songs' }) })
    await expect(songs.locator('tbody tr')).toHaveCount(36)
    // Its other music: listened to and exported.
    const music = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Game music' }) })
    await expect(music.locator('tbody tr')).toHaveCount(3)
    const title = await downloadFrom(page, music.locator('tr').filter({ hasText: 'Title music' }).getByRole('button', { name: 'Export MIDI' }))
    expect(title.suggestedFilename()).toBe('title_music.mid')
    const brass = songs.locator('tbody tr').filter({ hasText: 'Brass Bonanza' })
    await expect(brass).toContainText('12.')
    const midi = await downloadFrom(page, brass.getByRole('button', { name: 'Export MIDI' }))
    expect(midi.suggestedFilename()).toBe('song_12.mid')
    // Any song can be replaced, the first too.
    await expect(songs.getByLabel('Replace song 1', { exact: true })).toBeAttached()
    await songs.getByLabel('Replace song 30', { exact: true }).setInputFiles(await midi.path())
    await expect(songs.getByText(/^Song 30 is now "Brass Bonanza", \d:\d\d long, on the organ\./)).toBeVisible()
    const thirtieth = songs.locator('tbody tr').nth(29)
    await expect(thirtieth).toContainText('Brass Bonanza (in place of Tarantella Napoletana')
    await shoot(page, { path: 'test-results/shots/nhl95-songs.png', fullPage: true })
    // The team page: six songs, the new one offered by its name.
    await team(page, 'Boston Bruins').click()
    await expect(page.getByLabel(/^Organ song: /)).toHaveCount(6)
    const goal = page.getByLabel('Organ song: Home goal')
    await expect(goal.locator('option', { hasText: '30. Brass Bonanza (in place of' })).toHaveCount(1)
    await goal.selectOption({ label: '12. Brass Bonanza' })
    await expect(page.getByRole('button', { name: 'Play the song: Home goal' })).toBeEnabled()
    await entry(page, /^Changes/).click()
    await expect(page.getByText('Song 30: "Brass Bonanza", from a MIDI file.')).toBeVisible()
    await expect(page.getByText(/Organ song, home goal: .* to 12\. Brass Bonanza\./)).toBeVisible()
    await entry(page, 'Music').click()
    await thirtieth.getByRole('button', { name: 'Put back the original' }).click()
    await expect(thirtieth).not.toContainText('in place of')
  })

  test("replaces its title music with the scouting report's MIDI file, each instrument once", async ({ page }) => {
    await page.goto('/')
    await romPicker(page).setInputFiles(nhl95Path)
    await entry(page, 'Music').click()
    const music = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Game music' }) })
    await expect(music.getByText(/Tested in the game by the NHL94 Match Viewer project\./).first()).toBeVisible()
    const midi = await downloadFrom(page, music.locator('tr').filter({ hasText: 'Scouting report music' }).getByRole('button', { name: 'Export MIDI' }))
    await music.getByLabel('Replace the title music').setInputFiles(await midi.path())
    await expect(music.getByText(/^Replacing the title music with/)).toBeVisible()
    // The editor's first choices: the drums the game's, the bass on the bass, NHL '95's own instruments offered.
    await expect(music.getByLabel('Part on MIDI channel 10')).toHaveValue('drums')
    const bass = music.getByLabel('Part on MIDI channel 1', { exact: true })
    await expect(bass).toHaveValue(String(0x11))
    await expect(bass.locator('option', { hasText: 'Organ' })).toHaveCount(0)
    // An instrument another part plays is not offered again; freed, it is.
    const second = music.getByLabel('Part on MIDI channel 2', { exact: true })
    await expect(second.locator('option', { hasText: 'Plucked bass' })).toBeDisabled()
    await bass.selectOption('out')
    await expect(second.locator('option', { hasText: 'Plucked bass' })).toBeEnabled()
    await bass.selectOption({ label: 'Plucked bass' })
    await music.getByRole('button', { name: 'Put it in' }).click()
    await expect(music.getByText(/^The title music is now "Scouting report music", 1:10 long, playing again from the start when it ends\./)).toBeVisible()
    const replaced = music.locator('tbody tr').first()
    await expect(replaced).toContainText('Scouting report music (in place of the title music)')
    await replaced.getByRole('button', { name: 'Play' }).click()
    await expect(music.locator('.song-controls')).toContainText('Playing Scouting report music')
    await replaced.getByRole('button', { name: 'Stop' }).click()
    await entry(page, /^Changes/).click()
    await expect(page.getByText('Title music: "Scouting report music", from a MIDI file.')).toBeVisible()
    await entry(page, 'Music').click()
    await replaced.getByRole('button', { name: 'Put back the original' }).click()
    await expect(replaced).toContainText('Title music')
    await expect(replaced.getByRole('button', { name: 'Put back the original' })).toHaveCount(0)
  })
})
