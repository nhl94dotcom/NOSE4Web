import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { checkProject } from '../src/core/check'
import { findGame } from '../src/core/games'
import { banner, bannerSharedWith, bannersEditable, menuLogo, pictureSpace, rinkLogo } from '../src/core/graphics'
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

  // The in-game banners are in two sets with the same map: $1DD366, drawn in games, and $1F3366, which the playoff tree
  // draws in its own colours.
  const GAME = 0x1dd366
  const TREE = 0x1f3366
  const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
  const u32 = (rom: Uint8Array, at: number) => u16(rom, at) * 0x10000 + u16(rom, at + 2)
  // Team by team, the pixels as the map at `at` and its tiles give them.
  const drawn = (rom: Uint8Array, at: number) =>
    Array.from({ length: 32 }, (_, team) => {
      const map = at + u32(rom, at + 4) + 4 + team * 44
      return Array.from({ length: 88 * 16 }, (_, i) => {
        const [x, y] = [i % 88, Math.floor(i / 88)]
        const entry = u16(rom, map + ((y >> 3) * 11 + (x >> 3)) * 2)
        const [sx, sy] = [entry & 0x800 ? 7 - (x & 7) : x & 7, entry & 0x1000 ? 7 - (y & 7) : y & 7]
        const byte = rom[at + 10 + (entry & 0x7ff) * 32 + sy * 4 + (sx >> 1)]
        return sx & 1 ? byte & 15 : byte >> 4
      })
    })
  const changedTeams = (a: number[][], b: number[][]) => a.flatMap((pixels, team) => (pixels.every((pixel, i) => pixel === b[team][i]) ? [] : [team]))

  it('changes both sets of in-game banners together, each in its own colours', () => {
    const project = openRom(read())
    expect((['menu', 'visitor', 'game'] as const).map((kind) => bannersEditable(project, kind))).toEqual([true, true, true])
    const before = { game: drawn(project.bytes, GAME), tree: drawn(project.bytes, TREE) }
    // The last team gets the first's banner, and team 6, whose tree colours were picked by hand, is put in as it is.
    const gameBanners = { 31: banner(project, 'game', 0), 6: banner(project, 'game', 6) }
    const rom = buildRom({ ...project, graphics: { ...project.graphics, gameBanners } })
    const after = { game: drawn(rom, GAME), tree: drawn(rom, TREE) }
    expect(after.game[31]).toEqual(before.game[0])
    expect(after.tree[31]).toEqual(before.tree[0])
    expect([changedTeams(after.game, before.game), changedTeams(after.tree, before.tree)]).toEqual([[31], [31]])
    const again = openRom(rom)
    expect(bannersEditable(again, 'game')).toBe(true)
    // Nothing outside the two blocks is touched, but for the header's checksum.
    const rest = rom.slice()
    for (const at of [GAME, TREE]) rest.set(project.bytes.subarray(at, at + 0x5e0e), at)
    rest.set(project.bytes.subarray(0x18e, 0x190), 0x18e)
    expectSameBytes(rest, project.bytes)
    // A new banner takes any pixels: each of the 15 colours has one on the tree, and see-through stays so.
    const all = { width: 88, height: 16, pixels: Uint8Array.from({ length: 88 * 16 }, (_, i) => i % 16) }
    const tree = drawn(buildRom({ ...again, graphics: { ...again.graphics, gameBanners: { 3: all } } }), TREE)[3]
    expect(tree.every((pixel, i) => (pixel === 0) === (i % 16 === 0))).toBe(true)
  })

  // Game Setup's HOME and VISITOR: one picture each, and no room to give every team its own.
  it('knows that its menu banners are shared by every team, and its in-game banners are not', () => {
    const project = openRom(read())
    expect((['menu', 'visitor', 'game'] as const).map((kind) => bannerSharedWith(project, kind, 5).length)).toEqual([32, 32, 1])
    expect(pictureSpace(project)).toBeNull()
  })

  it('leaves its in-game banners alone where the two sets are not laid out alike', () => {
    const rom = read()
    rom[TREE + u32(rom, TREE + 4) + 5] ^= 1
    const project = openRom(rom)
    expect(bannersEditable(project, 'game')).toBe(false)
    expect(() => withTeamOrder(project, project.teams.map((_, i) => i).reverse())).toThrow('keeps its logos or banners in a way the editor cannot follow')
  })

  it('moves its teams with everything of theirs, and back again', () => {
    const project = openRom(read())
    const order = project.teams.map((_, i) => i).reverse()
    const moved = openRom(buildRom(withTeamOrder(project, order)))
    expect(moved.teams).toEqual(order.map((was) => project.teams[was]))
    expect(pictures(moved)).toEqual(order.map((was) => pictures(project)[was]))
    for (const at of [GAME, TREE]) expect(drawn(moved.bytes, at)).toEqual(order.map((was) => drawn(project.bytes, at)[was]))
    expect(checkProject(moved).filter((f) => f.level === 'problem')).toEqual([])
    const back = openRom(buildRom(withTeamOrder(moved, order)))
    expect(back.teams).toEqual(project.teams)
    expect(back.settings).toEqual(project.settings)
    expect(pictures(back)).toEqual(pictures(project))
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
