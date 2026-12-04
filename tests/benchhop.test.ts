import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, hacksSupported, NO_HACKS, RECOMMENDED_FIXES } from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks } from '../src/core/nhl95hacks'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { M68k } from './m68k'

// The line change freeze fix (Match Viewer, 2026-12-04): the end of a hop over the boards with no one left to bring on.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { league30Rom?: string; otherRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const there = (names: string[]) => names.filter((name) => existsSync(path(name)))
const G94 = there(['nhl94.bin', ...(local.league30Rom ? [local.league30Rom] : []), ...(local.otherRoms ?? [])])
const G95 = there(['NHL95/NHL_95.bin', 'NHL95/W18.bin', 'NHL95/W18p.bin'])
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (bytes: Uint8Array, at: number, count: number) => Buffer.from(bytes.subarray(at, at + count)).toString('hex')

// From move.b newpnum(a3),d3 on, with a skater (an object at $FFB000) whose replacement is `player`, to play `position`.
// The players setplayer was asked for, and the object's position and player afterwards.
const OBJECT = 0xffb000
function land(rom: Uint8Array, jump: number, setplayer: number, player: number, position: number) {
  const asked: number[] = []
  const cpu = new M68k(rom, { [setplayer]: (c) => void asked.push(c.d[3] & 0xff) })
  cpu.a[7] = 0xfffff0
  cpu.a[3] = OBJECT
  cpu.write(OBJECT + 0x34, 2, 3)
  cpu.write(OBJECT + 0x60, 1, position)
  cpu.write(OBJECT + 0x61, 1, player)
  cpu.write(OBJECT + 0x66, 1, 9)
  cpu.call(jump - 8)
  expect(cpu.a[7] & 0xffffff).toBe(0xfffff0)
  return { asked, position: cpu.read(OBJECT + 0x34, 2), player: cpu.read(OBJECT + 0x66, 1), waiting: cpu.read(OBJECT + 0x60, 2) }
}

function check(rom: RomProject, on: RomProject, jump: number, setplayer: number) {
  expect(hex(rom.bytes, jump - 8, 14)).toBe('162b0061610000284ef9' + setplayer.toString(16).padStart(8, '0'))
  expect(hex(on.bytes, jump - 8, 10)).toBe('162b0061610000284eb9')
  // Someone to bring on: as in the original.
  for (const [player, position] of [[0, 1], [12, 4], [25, 5]]) {
    const after = land(on.bytes, jump, setplayer, player, position)
    expect(after).toEqual(land(rom.bytes, jump, setplayer, player, position))
    expect(after).toEqual({ asked: [player], position, player: 9, waiting: 0xffff })
  }
  // No one: the original asks for player $FF; now no one is asked for, and the object is off the ice with no player.
  expect(land(rom.bytes, jump, setplayer, 0xff, 0xff).asked).toEqual([0xff])
  expect(land(on.bytes, jump, setplayer, 0xff, 0xff)).toEqual({ asked: [], position: 0xffff, player: 0xff, waiting: 0xffff })
}

describe('the line change freeze fix', () => {
  it.each(G94)('NHL 94: %s', (name) => {
    const rom = open(name)
    if (!hacksSupported(rom.game)) return expect(name).not.toBe('nhl94.bin')
    const before = detectHacks(rom.bytes)
    if (before.unknown.includes('benchHopFix')) return expect(name).not.toBe('nhl94.bin')
    expect(before.choices.benchHopFix).toBe(false)
    const on = openRom(buildRom(applyHacks(rom, { ...before.choices, benchHopFix: true })))
    expect(detectHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, benchHopFix: true } })
    check(rom, on, 0xc842, 0x15aa4)
    expect(detectHacks(applyHacks(on, before.choices).bytes)).toEqual(before)
    expect(hex(applyHacks(on, before.choices).bytes, 0xc842, 6)).toBe('4ef900015aa4')
  })

  it.skipIf(!G94.includes('nhl94.bin'))('is not among the recommended fixes, and comes out byte for byte', () => {
    expect(RECOMMENDED_FIXES.benchHopFix).toBeUndefined()
    const rom = open('nhl94.bin')
    const back = applyHacks(applyHacks(rom, { ...NO_HACKS, benchHopFix: true }), NO_HACKS)
    expect(Buffer.compare(buildRom(back), buildRom(rom))).toBe(0)
  })

  it.each(G95)("NHL '95: %s", (name) => {
    const rom = open(name)
    const before = detectNhl95Hacks(rom.bytes)
    expect([before.choices.benchHopFix, before.unknown.includes('benchHopFix')]).toEqual([false, false])
    const on = openRom(buildRom(applyNhl95Hacks(rom, { benchHopFix: true })))
    expect(detectNhl95Hacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, benchHopFix: true } })
    check(rom, on, 0x82966, 0x83960)
    expect(Buffer.compare(buildRom(applyNhl95Hacks(on, { benchHopFix: false })), buildRom(rom))).toBe(0)
  })
})
