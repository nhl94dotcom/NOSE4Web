import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { compareProjects } from '../src/core/compare'
import { fanChanges, readCrowdFans, withFansAsOpened, withFansHidden, withFansOverChangesHidden } from '../src/core/crowdfans'
import { drawGenesisRink, importGenesisRink } from '../src/core/genesisrink'
import { pictureToImage } from '../src/core/graphics'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { buildRom, openRom } from '../src/core/rom'
import { withRinkTheme } from '../src/core/rinkthemes'

// The fans who move in the stands (crowdfans.ts), Genesis NHL 94 and NHL '95.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const differing = (a: Uint8Array, b: Uint8Array) => {
  const out: number[] = []
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) out.push(i)
  return out
}
// The rink's own colours and the first two teams', as the page draws and imports it.
const paletteOf = (project: ReturnType<typeof open>) => {
  const drawn = drawGenesisRink(project.bytes, project.teams[0].palette.slice(0, 16), project.teams[1].palette.slice(16, 32))!
  return [...project.rinkPalette.slice(0, 32), ...drawn.palette.slice(32)]
}

const GAMES = [
  // The penalty boxes' entries (Match Viewer's listing): NHL 94's frames 26-31 and 57-62, NHL '95's 12-17.
  {
    name: 'nhl94.bin',
    // 102 of the crowd, then 61 of the stands' arena animations (2026-11-29).
    fans: 163,
    sideOn: true,
    table: 0xa5a9e,
    penalty: [
      [0xa74de, 0xa753e],
      [0xa787e, 0xa78ae],
    ],
  },
  { name: 'NHL95/NHL_95.bin', fans: 59, sideOn: false, table: 0x18c932, penalty: [[0x18da18, 0x18daa8]] },
]
const inPenalty = (game: (typeof GAMES)[number], at: number) => game.penalty.some(([from, to]) => at >= from && at < to)

for (const game of GAMES) {
  describe.skipIf(!existsSync(path(game.name)))(`the fans of ${game.name}`, () => {
    it(`reads ${game.fans} fans over the rink, none hidden`, () => {
      const fans = readCrowdFans(open(game.name))!
      expect(fans.rink).toHaveLength(game.fans)
      expect(fans.rink.every((fan) => !fan.hidden && !fan.partly)).toBe(true)
      expect(fans.sideOn.length > 0).toBe(game.sideOn)
      expect(fans.lost).toBe(0)
      // Every entry is in the frame table's fan frames (after the table, before the penalty boxes').
      for (const fan of [...fans.rink, ...fans.sideOn]) for (const e of fan.entries) expect(e.at > game.table && !inPenalty(game, e.at)).toBe(true)
    })

    it('hides a fan and shows it again byte for byte, and leaves the penalty boxes alone', () => {
      const project = open(game.name)
      const hidden = withFansHidden(project, 'rink', [0, 5], true)
      const fans = readCrowdFans(hidden)!
      expect(fans.rink.filter((f) => f.hidden).map((f) => fans.rink.indexOf(f))).toEqual([0, 5])
      // Only the hidden entries' x words changed.
      const xs = new Set([...fans.rink[0].entries, ...fans.rink[5].entries].flatMap((e) => [e.xAt, e.xAt + 1]))
      const changed = differing(project.bytes, hidden.bytes)
      expect(changed.length).toBeGreaterThan(0)
      expect(changed.every((i) => xs.has(i))).toBe(true)
      expect(changed.some((i) => inPenalty(game, i))).toBe(false)
      // The same fans, in the same places, hidden or not.
      expect(fans.rink.map((f) => [f.x, f.y, f.width, f.height])).toEqual(readCrowdFans(project)!.rink.map((f) => [f.x, f.y, f.width, f.height]))
      const shown = withFansHidden(hidden, 'rink', [0, 5], false)
      expect(differing(project.bytes, shown.bytes)).toEqual([])
      // And as the ROM was opened again.
      expect(differing(project.bytes, withFansAsOpened(hidden, project).bytes)).toEqual([])
      // In a finished ROM, opened again: still hidden, and shown again from it alone.
      const reopened = openRom(buildRom(hidden))
      expect(readCrowdFans(reopened)!.rink.filter((f) => f.hidden)).toHaveLength(2)
    })

    it('hides the fans over a block painted on the stands, and only those', () => {
      const project = open(game.name)
      const palette = paletteOf(project)
      const drawn = drawGenesisRink(project.bytes, palette.slice(32, 48), palette.slice(48, 64))!
      const picture = { ...drawn.picture, height: 680, pixels: drawn.picture.pixels.slice(0, 384 * 680) }
      // A block of one colour over the top stands, x 96 to 191, y 0 to 15.
      for (let y = 0; y < 16; y++) for (let x = 96; x < 192; x++) picture.pixels[y * 384 + x] = 3
      const after = { ...project, bytes: importGenesisRink(project.bytes, 'play', { rgba: pictureToImage(picture, palette), width: 384, height: 680 }, palette, 'keep-new').rom }
      const { project: done, hidden } = withFansOverChangesHidden(project, after)
      const fans = readCrowdFans(done)!
      const over = (f: (typeof fans.rink)[number]) => f.x < 192 && f.x + f.width > 96 && f.y < 16
      expect(hidden).toBeGreaterThan(0)
      expect(fans.rink.filter((f) => f.hidden).length).toBe(hidden)
      expect(fans.rink.filter((f) => f.hidden).every(over)).toBe(true)
      expect(fans.rink.filter(over).every((f) => f.hidden)).toBe(true)
    })
  })
}

// The stands' arena animations (Match Viewer, 2026-11-29): each animation's pieces make fans of their own, after the
// crowd's; the man who bangs on the glass (list $EAB10) is two, one each side of centre, and the bench players
// standing up ($ED1B0) are not fans.
describe.skipIf(!existsSync(path('nhl94.bin')))('the arena animations as fans', () => {
  it('reads them, hides one by its x words only, and shows it again', () => {
    const project = open('nhl94.bin')
    const fans = readCrowdFans(project)!
    const arena = fans.rink.slice(102)
    expect(arena).toHaveLength(61)
    const pieces = arena.flatMap((f) => f.entries)
    // Lists $EA2EC, $EAB10, $EB816, $EC284: none of the bench's ($ED1B0 on), no blank (0, 0) piece.
    expect(pieces.every((e) => e.at >= 0xea2ec && e.at < 0xed1b0)).toBe(true)
    expect(pieces.some((e) => e.x === 0 && e.y === 0)).toBe(false)
    const glass = arena.filter((f) => f.entries[0].at >= 0xeab10 && f.entries[0].at < 0xeb816)
    expect(glass.map((f) => [f.x, f.y])).toEqual([
      [112, 16],
      [248, 16],
    ])
    const n = fans.rink.indexOf(glass[0])
    const hidden = withFansHidden(project, 'rink', [n], true)
    const xs = new Set(glass[0].entries.flatMap((e) => [e.xAt, e.xAt + 1]))
    expect(differing(project.bytes, hidden.bytes).every((i) => xs.has(i))).toBe(true)
    expect(readCrowdFans(hidden)!.rink[n].hidden).toBe(true)
    expect(differing(project.bytes, withFansHidden(hidden, 'rink', [n], false).bytes)).toEqual([])
    expect(differing(project.bytes, withFansAsOpened(hidden, project).bytes)).toEqual([])
  })
})

describe.skipIf(!existsSync(path('nhl94.bin')))('the fans with a rink theme', () => {
  it('hides the fans over the themed stands, on the rink and the side-on scoreboard, and keeps them in a project file', () => {
    const project = open('nhl94.bin')
    const themed = withRinkTheme(project, 'outdoor', paletteOf(project))
    const { project: done, hidden } = withFansOverChangesHidden(project, themed)
    const fans = readCrowdFans(done)!
    const rinkHidden = fans.rink.filter((f) => f.hidden).length
    expect(rinkHidden).toBeGreaterThan(60)
    expect(fans.sideOn.filter((f) => f.hidden).length).toBeGreaterThan(0)
    expect(hidden).toBe(rinkHidden + fans.sideOn.filter((f) => f.hidden).length)
    // The fans by hand: one shown again over the theme.
    const one = fans.rink.findIndex((f) => f.hidden)
    const kept = withFansHidden(done, 'rink', [one], false)
    const changes = fanChanges(kept, project)!
    expect(changes.show).toEqual([])
    const reopened = openProjectFile(open('nhl94.bin'), saveProjectFile(kept, project, 'test')).project
    expect(differing(readCrowdFansBytes(kept), readCrowdFansBytes(reopened))).toEqual([])
    expect(readCrowdFans(reopened)!.rink[one].hidden).toBe(false)
    expect(compareProjects(project, kept).map((d) => d.heading)).toContain('Fans in the stands')
    // All shown again: nothing for a project file to keep, and the crowd's bytes as they were.
    let back = withFansHidden(reopened, 'rink', fans.rink.map((_, n) => n), false)
    back = withFansHidden(back, 'sideOn', fans.sideOn.map((_, n) => n), false)
    expect(fanChanges(back, project)).toBeNull()
    expect(differing(readCrowdFansBytes(project), readCrowdFansBytes(back))).toEqual([])
  })

  it("leaves a ROM's other entries alone where an entry is hidden some other way", () => {
    const project = open('nhl94.bin')
    const fans = readCrowdFans(project)!
    const bytes = project.bytes.slice()
    const entry = fans.rink[3].entries[0]
    bytes.set([0x7f, 0xff], entry.xAt)
    const other = { ...project, bytes }
    // Without the ROM as opened its place is unknown; with it, the fan is there, partly hidden, and can be shown.
    expect(readCrowdFans(other)!.lost).toBe(1)
    const known = readCrowdFans(other, project.bytes)!
    expect(known.lost).toBe(0)
    expect(known.rink[3].partly).toBe(true)
    expect(differing(project.bytes, withFansHidden(other, 'rink', [3], false, project.bytes).bytes)).toEqual([])
  })
})

// The x words of every fan entry, to compare.
function readCrowdFansBytes(project: ReturnType<typeof open>): Uint8Array {
  const fans = readCrowdFans(project)!
  return Uint8Array.from([...fans.rink, ...fans.sideOn].flatMap((f) => f.entries.flatMap((e) => [project.bytes[e.xAt], project.bytes[e.xAt + 1]])))
}
