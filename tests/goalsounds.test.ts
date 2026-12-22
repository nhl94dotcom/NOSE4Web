import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GOAL_SIREN, goalSoundsSupported, readGoalSounds, withGoalSounds } from '../src/core/goalsounds'
import { CROWD_OWN, readCrowdColours, withCrowdColours } from '../src/core/crowdcolours'
import { buildRom, openRom } from '../src/core/rom'

// A goal sound for each home team (Genesis NHL 94 and NHL '95).

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const readU32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0
const hexOf = (b: Uint8Array) => Buffer.from(b).toString('hex')

for (const [name, site, sfx, gmode, home, nops] of [
  ['nhl94.bin', 0x1484a, 0x11132, 0xc2ea, 0xc330, '4e71'],
  ['NHL95/NHL_95.bin', 0x8c3b0, 0x677ac, 0xbef0, 0xbf54, '4e714e71'],
] as const) {
  describe.skipIf(!existsSync(path(name)))(`goal sounds on ${name}`, () => {
    it('hooks the goal siren, a table by home team and one for visitors, and comes out byte for byte', () => {
      const project = openRom(new Uint8Array(readFileSync(path(name))))
      expect(goalSoundsSupported(project)).toBe(true)
      expect(readGoalSounds(project)).toBeNull()
      const sounds = { home: project.teams.map((_, t) => (t === 0 ? 4 : t === 1 ? 0xb : t === 2 ? 0xffff : GOAL_SIREN)), visitors: 0xffff }
      const on = withGoalSounds(project, sounds)
      expect(hexOf(on.bytes.subarray(site, site + 2))).toBe('4eb9')
      expect(hexOf(on.bytes.subarray(site + 6, site + 6 + nops.length / 2))).toBe(nops)
      const code = readU32(on.bytes, site + 2)
      expect(code % 2).toBe(0)
      const w = (n: number) => n.toString(16).padStart(4, '0')
      const g = w(gmode)
      // Every instruction, as the comment in goalsounds.ts has it.
      expect(hexOf(on.bytes.subarray(code, code + 62))).toBe(
        '48e78080' + '4a6b0014' + '6a0a' + '08380001' + g + '6610' + '6008' + '08380001' + g + '6706' + '303a0060' + '600e' + '3038' + w(home) + 'd040' + '41fa0014' + '30300000' + '3f00' + '4eb9' + sfx.toString(16).padStart(8, '0') + '4cdf0101' + '4e75',
      )
      // The away word, read by move.w d16(pc): its extension word at 30, 30 + $60 = the table's 33rd word.
      expect(code + 30 + 0x60).toBe(code + 62 + 64)
      expect(readGoalSounds(on)).toEqual(sounds)
      const again = openRom(buildRom(on))
      expect(readGoalSounds(again)).toEqual(sounds)
      // Changed, then back to the siren everywhere.
      const changed = withGoalSounds(on, { ...sounds, visitors: GOAL_SIREN })
      expect(readGoalSounds(changed)!.visitors).toBe(GOAL_SIREN)
      const off = withGoalSounds(changed, null)
      expect(Buffer.compare(Buffer.from(off.bytes.subarray(0, project.bytes.length)), Buffer.from(project.bytes))).toBe(0)
      expect(readGoalSounds(off)).toBeNull()
      expect(readGoalSounds(withGoalSounds(project, { home: project.teams.map(() => GOAL_SIREN), visitors: GOAL_SIREN }))).toBeNull()
    })
  })
}

it.skipIf(!existsSync(path('NHL95/W18.bin')))('keeps a sound for every team of a 34-team league, past the first 32', () => {
  const project = openRom(new Uint8Array(readFileSync(path('NHL95/W18.bin'))))
  expect(project.teams.length).toBe(34)
  const sounds = { home: project.teams.map((_, t) => (t >= 32 ? 0xb : t === 0 ? 4 : GOAL_SIREN)), visitors: 0xffff }
  const on = withGoalSounds(project, sounds)
  expect(readGoalSounds(on)).toEqual(sounds)
  // The visitors' word follows all 34 (the code reads it at table + 68).
  const code = readU32(on.bytes, 0x8c3b0 + 2)
  expect((on.bytes[code + 30] << 8) | on.bytes[code + 31]).toBe(62 + 34 * 2 - 30)
  expect(readGoalSounds(withGoalSounds(on, null))).toBeNull()
  // On and off again and again: the same room each time, and the ROM back byte for byte (W18 keeps its own data at
  // the end; room freed before it was once lost each time).
  let rom = project
  const places = new Set<number>()
  for (let k = 0; k < 3; k++) {
    rom = withGoalSounds(rom, sounds)
    places.add(readU32(rom.bytes, 0x8c3b0 + 2))
    rom = withGoalSounds(rom, null)
  }
  expect(places.size).toBe(1)
  expect(Buffer.compare(Buffer.from(rom.bytes), Buffer.from(project.bytes))).toBe(0)
  // A table an older version built for 32 teams: the teams past it read as the siren, not the bytes after the table.
  const old = withGoalSounds({ ...project, teams: project.teams.slice(0, 32) }, { home: sounds.home.slice(0, 32), visitors: 0xffff })
  const read = readGoalSounds({ ...old, teams: project.teams })!
  expect(read.home.slice(32)).toEqual([GOAL_SIREN, GOAL_SIREN])
  expect(read.home.slice(0, 32)).toEqual(sounds.home.slice(0, 32))
})

// W18 has no NOSE end mark: a table ending in No siren ($FFFF) is kept from the next claim by its end tag (the review
// of 2026-12-22), and each comes out byte for byte.
it.skipIf(!existsSync(path('NHL95/W18.bin')))("keeps W18's table ending in No siren from being taken as room", () => {
  const project = openRom(new Uint8Array(readFileSync(path('NHL95/W18.bin'))))
  const silent = { home: project.teams.map((_, t) => (t === 0 ? 4 : 0xffff)), visitors: 0xffff }
  const on = withGoalSounds(project, silent)
  // Team 33 too: the crowd table holds all 34 teams (Match Viewer, 2026-12-22: it held 32, so 32 and 33 read the
  // end tag and the goal code after it).
  const crowd = project.teams.map((_, t): [number, number] => (t === 0 ? [0x00e, 0x0e0] : t === 33 ? [0xe00, 0xeee] : [CROWD_OWN, CROWD_OWN]))
  const both = withCrowdColours(on, crowd)
  expect(readGoalSounds(both)).toEqual(silent)
  expect(readCrowdColours(both)).toEqual(crowd)
  // Changed again, the crowd colours ending in $FFFF too: the goal sounds stay.
  const changed = withGoalSounds(both, { ...silent, home: silent.home.map((s, t) => (t === 1 ? 0xb : s)) })
  expect(readCrowdColours(changed)).toEqual(readCrowdColours(both))
  const off = withGoalSounds(withCrowdColours(changed, null), null)
  expect(Buffer.compare(Buffer.from(off.bytes), Buffer.from(project.bytes))).toBe(0)
})

it.skipIf(!existsSync(path('NHL94.smc')))('is not offered on the SNES', () => {
  expect(goalSoundsSupported(openRom(new Uint8Array(readFileSync(path('NHL94.smc')))))).toBe(false)
})
