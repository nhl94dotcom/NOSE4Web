import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { arenaColoursFromBanners, arenaColoursSupported, readArenaColours, RINK_OWN, withArenaColours } from '../src/core/arenacolours'
import { bannerColors } from '../src/core/graphics'
import { readGoalSounds, withGoalSounds } from '../src/core/goalsounds'
import { colorRgb } from '../src/core/color'
import { buildRom, openRom } from '../src/core/rom'

// Each home team's rink colours (Genesis NHL 94): line 0's colours 5 and 9, set by HomeTeam after setupIceRinkPal.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hexOf = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
const readU32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0

describe.skipIf(!existsSync(path('nhl94.bin')))('each home team’s rink colours', () => {
  it('hooks setupIceRinkPal, sets the two colours from a table by home team, and comes out byte for byte', () => {
    const project = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
    expect(arenaColoursSupported(project)).toBe(true)
    expect(readArenaColours(project)).toBeNull()
    const colours = project.teams.map((_, t): [number, number] => (t === 0 ? [0x00e, 0x0e0] : t === 1 ? [RINK_OWN, 0xe00] : [RINK_OWN, RINK_OWN]))
    const on = withArenaColours(project, colours)
    const at = 0x16c96
    expect(hexOf(on.bytes, at, 2)).toBe('4ef9')
    const code = readU32(on.bytes, at + 2)
    // The routine as it was (Rinktilelist, palfadenew $BD28), then HomeTeam ($C330) x 4 into the table.
    expect(hexOf(on.bytes, code, 30)).toBe('207c0005605ad1d0700f327cbd2822d851c8fffc3038c330e54841fa0046')
    // colour 5 to palfadenew + 10, colour 9 to + 18, each unless $FFFF.
    expect(hexOf(on.bytes, code + 30, 30)).toBe('0c70ffff0000670631f00000bd320c70ffff0002670631f00002bd3a4e75')
    // The horizontal scoreboard (SetHor $12B94, ClrHor $12B40) has the rink's own two colours: SetHor's bset puts
    // them back, ClrHor's bclr goes on to the team's.
    expect(hexOf(on.bytes, 0x12b98, 6)).toBe('4eb9' + (code + 60).toString(16).padStart(8, '0'))
    expect(hexOf(on.bytes, 0x12b44, 6)).toBe('4eb9' + (code + 88).toString(16).padStart(8, '0'))
    expect(hexOf(on.bytes, code + 60, 28)).toBe('08f80007c2ec207c0005605ad1d031e8000abd3231e80012bd3a4e75')
    expect(hexOf(on.bytes, code + 88, 14)).toBe('08b80007c2ec6000ffb4000e00e0')
    expect(hexOf(on.bytes, code + 98, 8)).toBe('000e00e0ffff0e00')
    expect(readArenaColours(openRom(buildRom(on)))).toEqual(colours)
    const off = withArenaColours(on, null)
    expect(Buffer.compare(Buffer.from(off.bytes.subarray(0, project.bytes.length)), Buffer.from(project.bytes))).toBe(0)
    expect(readArenaColours(withArenaColours(project, colours.map(() => [RINK_OWN, RINK_OWN])))).toBeNull()
  })

  it("takes each team's two colours from its banner: the darker for the markings, unless too light for the ice", () => {
    const project = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
    const colours = arenaColoursFromBanners(project)
    expect(colours).toHaveLength(project.teams.length)
    const light = (w: number) => {
      const [r, g, b] = colorRgb(w)
      return (0.299 * r + 0.587 * g + 0.114 * b) / 255
    }
    colours.forEach(([trim, markings], team) => {
      const banner = bannerColors(project, team)
      expect(banner).toContain(trim)
      if (markings !== RINK_OWN) {
        expect(banner).toContain(markings)
        expect(light(markings)).toBeLessThanOrEqual(0.7)
        expect(light(markings)).toBeLessThanOrEqual(light(trim))
      }
    })
    // Put in, and read back the same.
    expect(readArenaColours(withArenaColours(project, colours))).toEqual(colours)
  })

  // The review of 2026-12-22: in a ROM without NOSE's end mark (CDL Season 12), the table's last entries on the rink's
  // own ($FFFF) looked like room, and goal sounds claimed after it went into the table; changing the colours then freed
  // the start of the goal-sound code. Each now ends with a word that is not $FF.
  it.skipIf(!existsSync(path('CDL_Season_12.bin')))('keeps its table ending in the rink’s own from being taken as room', () => {
    const project = openRom(new Uint8Array(readFileSync(path('CDL_Season_12.bin'))))
    const colours = project.teams.map((_, t): [number, number] => (t < project.teams.length - 2 ? [0x00e, 0x0e0] : [RINK_OWN, RINK_OWN]))
    const on = withArenaColours(project, colours)
    const silent = { home: project.teams.map(() => 0xffff), visitors: 0xffff }
    const both = withGoalSounds(on, silent)
    expect(readArenaColours(both)).toEqual(readArenaColours(on))
    expect(readGoalSounds(both)).toEqual(silent)
    // Changed again: the goal sounds stay, and each comes out byte for byte.
    const changed = withArenaColours(both, colours.map(([a, b], t) => (t === 0 ? [0x0ee, b] : [a, b])))
    expect(readGoalSounds(changed)).toEqual(silent)
    expect(readArenaColours(changed)?.[0]).toEqual([0x0ee, 0x0e0])
    const off = withArenaColours(withGoalSounds(changed, null), null)
    expect(Buffer.compare(buildRom(off), buildRom(project))).toBe(0)
  })

  it.skipIf(!existsSync(path('NHL 94 - 34 Team by slapshot67 v1.1.bin')))('has colours for every team of a 34-team league', () => {
    const project = openRom(new Uint8Array(readFileSync(path('NHL 94 - 34 Team by slapshot67 v1.1.bin'))))
    expect(project.teams.length).toBe(34)
    const colours = project.teams.map((_, t): [number, number] => [t * 2, t === 33 ? RINK_OWN : 0x0e0])
    const on = withArenaColours(project, colours)
    expect(readArenaColours(openRom(buildRom(on)))).toEqual(colours)
    // As the game reads them: two words at HomeTeam x 4 from the table the lea (at 26) reaches, past the count.
    const code = readU32(on.bytes, 0x16c96 + 2)
    expect(hexOf(on.bytes, code + 26, 4)).toBe('41fa0048')
    expect(hexOf(on.bytes, code + 98, 2)).toBe('0022')
    expect(hexOf(on.bytes, code + 28 + 0x48 + 32 * 4, 8)).toBe('004000e00042ffff')
    expect(Buffer.compare(Buffer.from(withArenaColours(on, null).bytes), Buffer.from(project.bytes))).toBe(0)
    // An earlier build's table of 32: the last two teams read as the rink's own, and get theirs with the next change.
    const earlier = { ...withArenaColours({ ...project, teams: project.teams.slice(0, 32) }, colours.slice(0, 32)), teams: project.teams }
    expect(readArenaColours(earlier)!.slice(31)).toEqual([colours[31], [RINK_OWN, RINK_OWN], [RINK_OWN, RINK_OWN]])
    expect(readArenaColours(withArenaColours(earlier, colours))).toEqual(colours)
  })

  it.skipIf(!existsSync(path('NHL95/NHL_95.bin')))("is not offered on NHL '95 (its shared colours not yet known)", () => {
    expect(arenaColoursSupported(openRom(new Uint8Array(readFileSync(path('NHL95/NHL_95.bin')))))).toBe(false)
  })
})
