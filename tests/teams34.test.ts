import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkProject } from '../src/core/check'
import { FIGHT_BLOCKS } from '../src/core/fightdata'
import { findGame } from '../src/core/games'
import { canAddGenesisScoreLogos, genesisScoreLogo, withGenesisScoreLogosAdded, withGenesisScoreLogosTakenOut } from '../src/core/genesisscorelogos'
import { banner, expandPictureSpace, menuLogo, rinkLogo, type Picture } from '../src/core/graphics'
import { applyHacks, detectHacks, RECOMMENDED_FIXES, type HackChoices } from '../src/core/hacks'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { withTeamOrder } from '../src/core/teamorder'
import { expectSameBytes } from './samebytes'

// slapshot67's 34-team ROMs of NHL 94: v1.0, 2 MB and full to its end; v1.1, 3 MB, with chaos's save memory switching.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const SMALL = 'NHL 94 - 34 Team by slapshot67 v1.0.bin'
const LARGE = 'NHL 94 - 34 Team by slapshot67 v1.1.bin'
const read = (name: string) => new Uint8Array(readFileSync(path(name)))
const both = [SMALL, LARGE].filter((name) => existsSync(path(name)))
const code = (rom: Uint8Array) => String.fromCharCode(...rom.subarray(0x180, 0x18e))
const SWITCH = Uint8Array.from(atob(FIGHT_BLOCKS[0].bytes), (c) => c.charCodeAt(0))
const hacked = (project: RomProject, extra: Partial<HackChoices>) => applyHacks(project, { ...detectHacks(project.bytes).choices, ...extra })
const pictures = (p: RomProject) =>
  p.teams.map((_, team) => [rinkLogo(p, team), menuLogo(p, team), ...(['menu', 'visitor', 'game'] as const).map((kind) => banner(p, kind, team))])
const noise = (like: Picture, colours: number[], seed: number): Picture => {
  let n = seed
  return { ...like, pixels: like.pixels.map(() => colours[(n = (n * 1103515245 + 12345) & 0x7fffffff) % colours.length]) }
}

it('knows the 34-team code, and no team table past 30 in a ROM without one', () => {
  const none = new Uint8Array(0x200)
  expect(findGame('GM T-50656 -34', none)?.title).toBe('NHL 94 (34 teams)')
  expect(findGame('GM T-50656-F34', none)?.title).toBe('NHL 94 (34 teams), 0–15 ratings')
  // Its save memory's limit is said, whatever its ratings; the 30-team ROM's is on the Help page.
  expect(findGame('GM T-50656 -34', none)?.notice).toContain('Keep User Records off')
  expect(findGame('GM T-50656-F34', none)?.notice).toMatch(/0 to 15.*Keep User Records off/)
  expect(findGame('GM T-50656 -3B', none)?.notice).toBe('')
  expect(findGame('GM T-50656 -3B', none)?.teamCount).toBe(30)
  expect(findGame('GM T-50656 -04', none)).toBeUndefined()
})

describe.skipIf(both.length === 0)("slapshot67's 34-team ROMs", () => {
  it.each(both)('%s opens with 34 teams and saves as it was', (name) => {
    const rom = read(name)
    const project = openRom(rom)
    expect(project.game.title).toBe('NHL 94 (34 teams)')
    expect(project.teams).toHaveLength(34)
    expect(project.graphicsSupported).toBe(true)
    expect(project.settings.menuTeams?.offered).toBe(34)
    expect(checkProject(project).filter((f) => f.level === 'problem')).toEqual([])
    expect(detectHacks(project.bytes).unknown).toEqual([])
    expectSameBytes(buildRom(project), rom)
    // The hacks it has, applied again.
    expectSameBytes(hacked(project, {}).bytes, project.bytes)
  })

  it.each(both)('%s: the last teams have pictures of their own to change', (name) => {
    const project = openRom(read(name))
    const before = pictures(project)
    const roomy = expandPictureSpace(project)
    expect(pictures(roomy)).toEqual(before)
    const logo = noise(before[33][0], [1, 2, 3], 5)
    const shown = before[31][4]
    const after = pictures(openRom(buildRom({ ...project, graphics: { ...project.graphics, rinkLogos: { 33: logo }, gameBanners: { 32: shown } } })))
    expect(after[33][0]).toEqual(logo)
    expect(after[32][4]).toEqual(shown)
    const others = (list: typeof before) => list.filter((_, i) => i < 32)
    expect(others(after)).toEqual(others(before))
  })

  it.each(both)('%s stays a 34-team ROM with another base weight and rating scale', (name) => {
    const project = openRom(read(name))
    const era = hacked(project, { baseWeight: 144 })
    expect(code(era.bytes)).toBe('GM T-50656 -3V')
    const again = openRom(buildRom(era))
    expect(again.game.title).toBe('NHL 94 (34 teams), base weight 144')
    expect(again.teams).toHaveLength(34)
    expect(code(hacked(again, { baseWeight: 140 }).bytes)).toBe('GM T-50656 -34')
    const wide = openRom(buildRom(hacked(project, { wideRatings: true })))
    expect(code(wide.bytes)).toBe('GM T-50656-F34')
    expect(wide.teams).toHaveLength(34)
    expect(wide.game.playerAttributeKinds[1]).toBe('value')
  })

  it.each(both)('%s keeps its own goalie pull until the fix goes over it', (name) => {
    const project = openRom(read(name))
    const pull = (p: RomProject) => p.bytes[0xf75f]
    expect(pull(project)).toBe(1)
    expect(pull(hacked(project, { secondAssist: true }))).toBe(1)
    const fixed = hacked(project, { goaliePullFix: true })
    expect(detectHacks(fixed.bytes).choices.goaliePullFix).toBe(true)
    expect(pull(fixed)).toBe(2)
  })

  it.each(both)('%s: teams can change places, and a project file brings the work back', (name) => {
    const project = openRom(read(name))
    const order = project.teams.map((_, i) => i)
    ;[order[0], order[33]] = [33, 0]
    const moved = openRom(buildRom(withTeamOrder(project, order)))
    expect(moved.teams[33].players).toEqual(project.teams[0].players)
    expect(pictures(moved)[0]).toEqual(pictures(project)[33])
    const edited = { ...project, teams: project.teams.map((t, i) => (i === 33 ? { ...t, names: ['Test', ...t.names.slice(1)] } : t)) }
    expect(openProjectFile(openRom(read(name)), saveProjectFile(edited, edited, 'x')).project.teams[33].names[0]).toBe('Test')
  })

  it.skipIf(!both.includes(LARGE))('v1.1 takes the score logos, and gives them back', () => {
    const project = openRom(read(LARGE))
    expect(canAddGenesisScoreLogos(project)).toBe(true)
    const added = openRom(buildRom(withGenesisScoreLogosAdded(project)))
    expect(genesisScoreLogo(added, 33)).not.toBeNull()
    expectSameBytes(buildRom(withGenesisScoreLogosTakenOut(added)), buildRom(project))
  })

  it.skipIf(!both.includes(SMALL))('v1.0 has no room for fighting or the bot, and says so', () => {
    const project = openRom(read(SMALL))
    expect(() => hacked(project, { fighting: 'on' })).toThrow('Something is already in this ROM where the fighting patch puts its code')
    expect(() => hacked(project, { romBot: 'expert' })).toThrow('The ROM bot needs 38 KB of room')
    const fixed = hacked(project, RECOMMENDED_FIXES)
    expect(detectHacks(fixed.bytes).unknown).toEqual([])
    expect(openRom(buildRom(fixed)).teams).toEqual(project.teams)
  })

  it.skipIf(!both.includes(LARGE))('v1.1 takes fighting, the bot and the rest together, and keeps its save memory switching without them', () => {
    const project = openRom(read(LARGE))
    const all: Partial<HackChoices> = { ...RECOMMENDED_FIXES, speedUp: true, fighting: 'arcade', romBot: 'expert', boxScoreQr: true, boxScoreQrAfter: true }
    const full = openRom(buildRom(hacked(project, all)))
    const state = detectHacks(full.bytes)
    expect(state.unknown).toEqual([])
    expect(state.choices).toMatchObject(all)
    expect(full.teams).toEqual(project.teams)
    expect(pictures(full)).toEqual(pictures(project))
    expect(full.bytes.length).toBe(0x300000)
    // Its own data past the patch, as it was.
    expectSameBytes(full.bytes.subarray(0x20a880), project.bytes.subarray(0x20a880))
    const out = hacked(full, detectHacks(project.bytes).choices)
    expectSameBytes(out.bytes.subarray(0x1f9a00, 0x1f9a00 + SWITCH.length), SWITCH)
    // Taken out, the ROM as it was.
    expectSameBytes(buildRom(out), buildRom(project))
    // Fighting alone.
    expectSameBytes(hacked(hacked(project, { fighting: 'on' }), { fighting: 'none' }).bytes, project.bytes)
  })
})
