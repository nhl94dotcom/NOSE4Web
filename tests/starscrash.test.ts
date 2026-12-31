import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, hacksSupported, NO_HACKS, RECOMMENDED_FIXES } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k } from './m68k'

// The Stars of the Game crash fix (Match Viewer's CDL Season 12 report, 2026-12-14): TakeTopStarScore with too few
// scores above 0.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const LEAGUES = ['CDL_Season_12.bin', 'RGDL_S01_FINAL.bin', 'IDL5_v02.bin'].filter((name) => existsSync(path(name)))
const TAKE = 0x185e0
const SCORES = 0xffcf36
const TEAMS = 0xffc6ce
const LEFT_OVER = 0xff0100

// Three stars taken from these 52 scores: each one's slot (0-51, home first).
function stars(rom: Uint8Array, scores: number[]): number[] {
  const cpu = new M68k(rom, {})
  cpu.a[7] = 0xfffff0
  scores.forEach((score, i) => cpu.write(SCORES + i * 4, 4, score >>> 0))
  const out: number[] = []
  for (let star = 0; star < 3; star++) {
    // What the caller leaves in a1, which the original takes as the best entry when there is none.
    cpu.a[1] = LEFT_OVER
    cpu.call(TAKE)
    out.push((cpu.d[0] & 0xffff) + ((cpu.a[2] & 0xffffff) === TEAMS ? 0 : 26))
  }
  return out
}

const many = Array.from({ length: 52 }, (_, i) => [5, 0, 900, 0, 12000, 7, 0, -3][i % 8] + (i === 30 ? 50000 : 0))
const tied = new Array<number>(52).fill(0)
const one = tied.map((_, i) => (i === 40 ? 500 : i === 1 ? 16000 : 0))
const losing = Array.from({ length: 52 }, (_, i) => (i < 26 ? (i === 0 ? -20000 : -2) : 2))

describe.skipIf(!existsSync(path('nhl94.bin')))('the Stars of the Game crash fix', () => {
  // Read when a test runs, not here: the clean checkout has no ROMs.
  let made: { rom: ReturnType<typeof open>; on: ReturnType<typeof open> } | undefined
  const both = () => {
    if (!made) {
      const rom = open('nhl94.bin')
      made = { rom, on: applyHacks(rom, { ...NO_HACKS, starsCrashFix: true }) }
    }
    return made
  }

  it('switches on and off byte for byte, and is among the recommended fixes (2026-12-16)', () => {
    const { rom, on } = both()
    expect(hacksSupported(rom.game)).toBe(true)
    expect(detectHacks(rom.bytes).choices.starsCrashFix).toBe(false)
    expect(detectHacks(on.bytes).choices.starsCrashFix).toBe(true)
    expect(Buffer.from(on.bytes.subarray(0x185e8, 0x185fe)).toString('hex')).toBe('70ff7433b09c6c00000843ecfffc201151cafff24691')
    expect(Buffer.compare(buildRom(applyHacks(on, NO_HACKS)), buildRom(rom))).toBe(0)
    expect(RECOMMENDED_FIXES.starsCrashFix).toBe(true)
  })

  it('takes the same stars as the original whenever three scores are above 0', () => {
    const { rom, on } = both()
    expect(stars(on.bytes, many)).toEqual(stars(rom.bytes, many))
    expect(stars(on.bytes, many)).toEqual([30, 4, 12])
    expect(stars(on.bytes, losing)).toEqual(stars(rom.bytes, losing))
  })

  it('takes real roster slots where the original takes what the caller left', () => {
    const { rom, on } = both()
    // No score above 0: the original's slots come from a1 (the crash), the fix's are the home team's first three.
    // ($0100 - $CF36) / 4 = $C72, far past the 52: the visitors' slot $C58, a team and no name.
    expect(stars(rom.bytes, tied)[0]).toBe(0xc72)
    expect(stars(on.bytes, tied)).toEqual([0, 1, 2])
    // Two above 0: both, then the first left at 0.
    expect(stars(on.bytes, one)).toEqual([1, 40, 0])
    expect(stars(rom.bytes, one).slice(0, 2)).toEqual([1, 40])
  })

  it.skipIf(LEAGUES.length === 0)('goes into league ROMs with their own star scores, and comes out', () => {
    for (const name of LEAGUES) {
      const league = open(name)
      const before = detectHacks(league.bytes)
      expect([name, before.choices.starsCrashFix, before.unknown.includes('starsCrashFix')]).toEqual([name, false, false])
      const fixed = applyHacks(league, { ...before.choices, starsCrashFix: true })
      expect(detectHacks(fixed.bytes)).toEqual({ ...before, choices: { ...before.choices, starsCrashFix: true } })
      expect(stars(fixed.bytes, tied)).toEqual([0, 1, 2])
      expect(Buffer.compare(buildRom(applyHacks(fixed, before.choices)), buildRom(applyHacks(league, before.choices)))).toBe(0)
    }
  })
})
