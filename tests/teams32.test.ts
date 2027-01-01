import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkProject } from '../src/core/check'
import { findGame } from '../src/core/games'
import { banner, bannersEditable, menuLogo, rinkLogo } from '../src/core/graphics'
import { applyHacks, detectHacks, RECOMMENDED_FIXES, type HackChoices } from '../src/core/hacks'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { claimSpace, releaseSpace } from '../src/core/space'
import { withTeamOrder } from '../src/core/teamorder'
import { expectSameBytes } from './samebytes'

// Adam Catalyst's 2025 Edition of NHL 94, v3.9: 32 teams, 2 MB, with its own code and colours at the very end.
const NAME = 'NHL 94 [h] 2025 AC v3.9 - 2026 02 25.bin'
const path = fileURLToPath(new URL(`../../${NAME}`, import.meta.url))
const read = () => new Uint8Array(readFileSync(path))
const hacked = (project: RomProject, extra: Partial<HackChoices>) => applyHacks(project, { ...detectHacks(project.bytes).choices, ...extra })
const pictures = (p: RomProject) =>
  p.teams.map((_, team) => [rinkLogo(p, team), menuLogo(p, team), ...(['menu', 'visitor', 'game'] as const).map((kind) => banner(p, kind, team))])

// A ROM whose team table has `count` teams, all laid out alike.
function withTable(count: number): Uint8Array {
  const rom = new Uint8Array(0x20000)
  for (let i = 0; i < count; i++) {
    const at = 0x10000 + i * 0x400
    rom.set([0, at >> 16, (at >> 8) & 0xff, at & 0xff], 0x30e + i * 4)
    rom.set([0, 0, 0, 0x50, 0, 0, 1, 0xf0, 2, 0x22, 2, 0x54], at)
  }
  return rom
}

it('counts the teams of a ROM with the 30-team code by its team table', () => {
  const teams = (count: number, code = 'GM T-50656 -30') => findGame(code, withTable(count))?.teamCount
  expect([30, 31, 32, 33, 34].map((count) => teams(count))).toEqual([30, 30, 32, 32, 34])
  expect(teams(32, 'GM T-50656-F3V')).toBe(32)
  expect(teams(32, 'GM T-50656 -00')).toBe(28)
  expect(findGame('GM T-50656-F3V', withTable(32))?.title).toBe('NHL 94 (32 teams), 0–15 ratings, base weight 144')
  expect(findGame('GM T-50656-F3V', withTable(32))?.notice).toMatch(/0 to 15.*the last four teams/)
})

describe('room in a 2 MB ROM whose end is in use', () => {
  const START = 0x1f9174
  const END = 0x1ff320
  const full = (code = 'GM T-50656-F3V') => {
    const rom = new Uint8Array(0x200000).fill(0x11)
    rom.set([...code].map((c) => c.charCodeAt(0)), 0x180)
    rom.fill(0xff, START, END)
    return rom
  }

  it('is found before the end, past the place of the fighting patch, and given back', () => {
    const before = full()
    const a = claimSpace(before, 0x200)!
    expect(a.at).toBeGreaterThanOrEqual(0x1f9c00)
    a.rom.fill(0xaa, a.at, a.at + 0x200)
    const b = claimSpace(a.rom, 0x200, true)!
    expect(b.at).toBeGreaterThanOrEqual(a.at + 0x200)
    b.rom.fill(0xbb, b.at, b.at + 0x200)
    expect(b.rom.subarray(0x1f9a00, 0x1f9c00).every((byte) => byte === 0xff)).toBe(true)
    b.rom.fill(0xff, b.at, b.at + 0x200)
    releaseSpace(b.rom, [{ start: a.at, end: a.at + 0x200 }])
    expectSameBytes(b.rom, before)
  })

  it('is refused where it is too small, in another game, or where a team could grow into it', () => {
    expect(claimSpace(full(), END - 0x1f9c00)).toBeNull()
    expect(claimSpace(full('GM T-50856 -00'), 0x200)).toBeNull()
    const team = full()
    team.set([0, 0x1f, 0x9a, 0x00], 0x30e + 31 * 4)
    expect(claimSpace(team, 0x200)).toBeNull()
  })
})

describe.skipIf(!existsSync(path))("Adam Catalyst's 2025 Edition", () => {
  it('opens with all 32 teams and saves as it was', () => {
    const rom = read()
    const project = openRom(rom)
    expect(project.game.title).toBe('NHL 94 (32 teams), 0–15 ratings, base weight 144')
    expect(project.teams.slice(29).map((team) => team.names[2])).toEqual(['Golden Knights', 'Capitals', 'Jets'])
    expect(project.settings.menuTeams?.offered).toBe(32)
    expect(checkProject(project).filter((f) => f.level === 'problem')).toEqual([])
    expect(pictures(project).flat().every((picture) => picture !== null)).toBe(true)
    expectSameBytes(buildRom(project), rom)
  })

  it('keeps an edit to its last team, and takes the work back from a project file', () => {
    const project = openRom(read())
    const edited = { ...project, teams: project.teams.map((t, i) => (i === 31 ? { ...t, names: ['Test', ...t.names.slice(1)] } : t)) }
    const again = openRom(buildRom(edited))
    expect(again.teams).toEqual(edited.teams)
    expect(openProjectFile(openRom(read()), saveProjectFile(edited, edited, 'x')).project.teams[31].names[0]).toBe('Test')
  })

  // $16D28 and $17BA0 read one set of in-game banners, $11F26 and $17674 another in other colours: changing one alone
  // would leave them different.
  it('shows its in-game banners but does not change them, or move its teams', () => {
    const project = openRom(read())
    expect((['menu', 'visitor', 'game'] as const).map((kind) => bannersEditable(project, kind))).toEqual([true, true, false])
    const order = project.teams.map((_, i) => i).reverse()
    expect(() => withTeamOrder(project, order)).toThrow('keeps its logos or banners in a way the editor cannot follow')
  })

  it('takes the recommended fixes, every team’s records, the speed-up and fighting, and gives them back', () => {
    const project = openRom(read())
    const { unknown, choices } = detectHacks(project.bytes)
    const wanted: Partial<HackChoices> = { ...RECOMMENDED_FIXES, teamRecords: true, speedUp: true, fighting: 'on' }
    const full = openRom(buildRom(hacked(project, wanted)))
    const state = detectHacks(full.bytes)
    expect(state.unknown).toEqual(unknown)
    const known = Object.entries(wanted).filter(([key]) => key !== 'bonuses' && !(unknown as string[]).includes(key))
    expect(state.choices).toMatchObject(Object.fromEntries(known))
    expect(full.teams).toEqual(project.teams)
    expect(pictures(full)).toEqual(pictures(project))
    // Its own code and colours at the end, as they were, but for the bodycheck and plus-minus code ($1FFD26-$1FFE07),
    // which NOSE4Web puts with the rest.
    for (const [from, to] of [[0x1ff320, 0x1ffb20], [0x1ffe08, 0x200000]]) expectSameBytes(full.bytes.subarray(from, to), project.bytes.subarray(from, to))
    expectSameBytes(buildRom(applyHacks(full, choices)), buildRom(applyHacks(project, choices)))
  })

  it('has no room for the ROM bot, and says so', () => {
    expect(() => hacked(openRom(read()), { romBot: 'expert' })).toThrow('The ROM bot needs 38 KB of room')
  })
})
