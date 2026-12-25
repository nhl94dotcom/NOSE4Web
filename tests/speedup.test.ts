import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, HackError, NO_HACKS, withRecommendedFixes } from '../src/core/hacks'
import { putSpeedUp, SPEED_UP_CREDIT, SPEED_UP_PIECES, SPEED_UP_SIZE, speedUpAt, speedUpCode, speedUpPiecesIn } from '../src/core/speedup'
import { buildRom, openRom } from '../src/core/rom'
import { readCrowdFans, withFansHidden } from '../src/core/crowdfans'
import { canAddGenesisBlood, hasGenesisBlood } from '../src/core/genesisblood'
import { expectSameBytes } from './samebytes'
import { ALL_HACKS } from './allhacks'

// The speed-up (src/core/speedup.ts): Match Viewer's patch of Abdul Ahmad's faster routines, version 1 of 2026-12-25.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const read = (name: string) => new Uint8Array(readFileSync(path(name)))
const EVERY = [0, 1, 2, 3, 4, 5, 6, 7]
const [PLAYERS, , , , , CROWD, , SKATING] = EVERY
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')

describe('the speed-up patch', () => {
  it("is Match Viewer's block, byte for byte", () => {
    const code = speedUpCode()
    expect(code.length).toBe(SPEED_UP_SIZE)
    expect(createHash('sha1').update(code).digest('hex')).toBe('bb9993bb228b88d9c91011125de79a9c71f5a76f')
    expect(Buffer.from(code.subarray(0, 10)).toString('latin1')).toBe('SPEEDH94\x01\x00')
  })

  it('names everyone the credit has to name', () => {
    for (const name of ['Abdul Ahmad', 'https://github.com/abdulahmad/NHL94Genesis', 'chaos', 'StaticEck', 'McMarkis (Mhopkinsinc)', 'Drezz', 'smozoma', 'kingraph']) {
      expect(SPEED_UP_CREDIT).toContain(name)
    }
    const readme = readFileSync(fileURLToPath(new URL('../README.md', import.meta.url)), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')
    expect(readme).toContain(SPEED_UP_CREDIT)
  })
})

describe.skipIf(!existsSync(path('nhl94.bin')))('the speed-up in the original game', () => {
  it("gives the ROM Match Viewer's patch makes, by its CRC32", () => {
    const rom = new Uint8Array(0x200000).fill(0xff)
    rom.set(read('nhl94.bin'))
    expect(putSpeedUp(rom, 0x100000)).toBe(8)
    rom.set([0x00, 0x1f, 0xff, 0xff], 0x1a4)
    rom.set([0x4e, 0x71, 0x4e, 0x71, 0x4e, 0x71], 0x300)
    let sum = 0
    for (let at = 0x200; at < rom.length; at += 2) sum = (sum + ((rom[at] << 8) | rom[at + 1])) & 0xffff
    rom.set([sum >> 8, sum & 0xff], 0x18e)
    expect(crc32(rom)).toBe(0x40907dd5)
  })

  it('goes in, is read back and comes out whole', () => {
    const rom = openRom(read('nhl94.bin'))
    expect([detectHacks(rom.bytes).choices.speedUp, speedUpAt(rom.bytes), speedUpPiecesIn(rom.bytes)]).toEqual([false, null, []])
    const on = openRom(buildRom(applyHacks(rom, { ...NO_HACKS, speedUp: true })))
    expect(detectHacks(on.bytes)).toEqual({ choices: { ...NO_HACKS, speedUp: true }, unknown: [] })
    expect(speedUpPiecesIn(on.bytes)).toEqual(EVERY)
    // Applied again: the same ROM.
    expectSameBytes(buildRom(applyHacks(on, detectHacks(on.bytes).choices)), buildRom(on))
    const out = applyHacks(on, NO_HACKS)
    expectSameBytes(out.bytes.subarray(0x200, rom.bytes.length), openRom(buildRom(rom)).bytes.subarray(0x200))
    expect(out.bytes.subarray(rom.bytes.length).every((byte) => byte === 0xff)).toBe(true)
  })

  it('goes in after every other hack, and an option changed later reaches its copies', () => {
    const rom = openRom(read('nhl94.bin'))
    const all = applyHacks(rom, ALL_HACKS)
    expect(detectHacks(all.bytes)).toEqual({ choices: ALL_HACKS, unknown: [] })
    // The crowd is switched off and the boost changed there; the rest go in.
    expect(speedUpPiecesIn(all.bytes)).toEqual(EVERY.filter((i) => i !== CROWD && i !== SKATING))
    // The others lie where they do without it.
    const without = applyHacks(rom, { ...ALL_HACKS, speedUp: false }).bytes
    const base = speedUpAt(all.bytes)!
    expect(base + SPEED_UP_SIZE).toBeLessThanOrEqual(0x1f9a00)
    const hooks = SPEED_UP_PIECES.map(({ at, old }) => [at, at + old.length / 2])
    const same = all.bytes.slice()
    for (const [from, to] of hooks) same.set(without.subarray(from, to), from)
    same.fill(0xff, base, base + SPEED_UP_SIZE)
    expectSameBytes(same, without)

    // The puck's friction is copied: +$807 in the block, $AC1D in the game.
    const on = applyHacks(rom, { ...NO_HACKS, speedUp: true })
    const slick = applyHacks(on, { ...NO_HACKS, speedUp: true, puckFriction: 6 }).bytes
    expect(speedUpPiecesIn(slick)).toEqual(EVERY)
    expect(slick[speedUpAt(slick)! + 0x807]).toBe(slick[0xac1d])
    expect(slick[0xac1d]).not.toBe(on.bytes[0xac1d])
  })

  it("carries the ROM bot's call at pad 2's read into its copy", () => {
    const both = applyHacks(openRom(read('nhl94.bin')), { ...NO_HACKS, romBot: 'expert', speedUp: true }).bytes
    expect(detectHacks(both)).toEqual({ choices: { ...NO_HACKS, romBot: 'expert', speedUp: true }, unknown: [] })
    expect(speedUpPiecesIn(both)).toEqual(EVERY)
    expect(hex(both, 0xad32, 2)).toBe('4eb9')
    expect(hex(both, speedUpAt(both)! + 0x924, 6)).toBe(hex(both, 0xad32, 6))
  })

  it('is made again when the ROM is built, from what the routines hold then', () => {
    const on = applyHacks(openRom(read('nhl94.bin')), { ...NO_HACKS, speedUp: true })
    // One byte of the crowd's sprites, as when a fan is hidden: the crowd's part cannot stay.
    const edited = { ...on, bytes: on.bytes.slice() }
    edited.bytes[0xa4b54 + 100] ^= 1
    const built = buildRom(edited)
    expect(speedUpPiecesIn(built)).toEqual(EVERY.filter((i) => i !== CROWD))
    expect(hex(built, 0x161d0, 6)).toBe('08380004c2f4')
    // Put back, it goes in again.
    const again = { ...on, bytes: built.slice() }
    again.bytes[0xa4b54 + 100] ^= 1
    expectSameBytes(buildRom(again), buildRom(on))
    // A table's address moved: carried.
    const moved = { ...on, bytes: on.bytes.slice() }
    moved.bytes.set([0x00, 0x12, 0x34, 0x56], 0xaefc)
    const after = buildRom(moved)
    expect(speedUpPiecesIn(after)).toContain(PLAYERS)
    expect(hex(after, speedUpAt(after)! + 0x6dc, 4)).toBe('00123456')
  })

  it('hides neither the fans nor head bleeding from the editor', () => {
    const rom = openRom(read('nhl94.bin'))
    const on = applyHacks(rom, { ...NO_HACKS, speedUp: true })
    expect(readCrowdFans(on)).toEqual(readCrowdFans(rom))
    expect(readCrowdFans(rom)!.rink.length).toBeGreaterThan(0)
    // A fan hidden: only the crowd's part goes, and comes back with the fan.
    const hidden = withFansHidden(on, 'rink', [0], true)
    expect(speedUpPiecesIn(buildRom(hidden))).toEqual(EVERY.filter((i) => i !== CROWD))
    expectSameBytes(buildRom(withFansHidden(openRom(buildRom(hidden)), 'rink', [0], false)), buildRom(on))

    expect(canAddGenesisBlood(on)).toBe(true)
    const bleeding = applyHacks(on, { ...NO_HACKS, speedUp: true, headBleeding: true })
    expect(hasGenesisBlood(bleeding)).toBe(true)
    const out = applyHacks(bleeding, NO_HACKS).bytes
    expectSameBytes(out.subarray(0x200, rom.bytes.length), applyHacks(on, NO_HACKS).bytes.subarray(0x200, rom.bytes.length))
  })

  it('leaves another version alone, and is refused without room or where no part fits', () => {
    const on = applyHacks(openRom(read('nhl94.bin')), { ...NO_HACKS, speedUp: true }).bytes
    const other = on.slice()
    other[speedUpAt(on)! + 8] = 2
    expect(speedUpAt(other)).toBeUndefined()
    expect(detectHacks(other).unknown).toContain('speedUp')

    const rom = new Uint8Array(0x200000).fill(0xff)
    rom.set(read('nhl94.bin'))
    const changed = rom.slice()
    rom[0x200000 - 5000] = 0
    const full = openRom(rom)
    const before = full.bytes.slice()
    expect(() => applyHacks(full, { ...NO_HACKS, speedUp: true })).toThrow(HackError)
    expect(() => applyHacks(full, { ...NO_HACKS, speedUp: true })).toThrow(/speed-up needs 5 KB/)
    expectSameBytes(full.bytes, before)
    // A byte of each part's routine changed.
    for (const { original } of SPEED_UP_PIECES) changed[original[0][0] + original[0][1] - 1] ^= 1
    expect(putSpeedUp(changed, 0x100000)).toBe(0)
  })
})

const LEAGUES = [
  'CDL_Season_12.bin', 'CDL_dynasty_03_FINAL.bin', 'DPWM3RegularSeason.bin', 'GDL_Season4.bin', 'IDL5_v02.bin', 'RGDL_S01_FINAL.bin',
  '2on2_update.bin', 'NHL94 3vs3 [Spring 2006 GENS].bin', 'NHL941on1.bin', 'nhl94juiced.bin', 'nhl94capitalism2.bin', 'NHL2008.bin',
].filter((name) => existsSync(path(name)))
describe.skipIf(LEAGUES.length === 0)('the speed-up in league ROMs', () => {
  // Numbered, so that no ROM's name appears in the test results.
  it.each(LEAGUES.map((name, n) => [n + 1, name] as const))('ROM %i: goes in and comes out', (_, name) => {
    const rom = openRom(read(name))
    const before = detectHacks(rom.bytes)
    expect([before.choices.speedUp, before.unknown.includes('speedUp')]).toEqual([false, false])
    const same = applyHacks(rom, before.choices)
    const on = openRom(buildRom(applyHacks(rom, { ...before.choices, speedUp: true })))
    expect(detectHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, speedUp: true } })
    expect(speedUpPiecesIn(on.bytes).length).toBeGreaterThanOrEqual(6)
    const out = applyHacks(on, before.choices)
    expectSameBytes(out.bytes.subarray(0x200, same.bytes.length), openRom(buildRom(same)).bytes.subarray(0x200))
    // With all the recommended fixes, as their button sets them.
    const wanted = withRecommendedFixes(before.choices, before.unknown)
    expect(wanted.speedUp).toBe(true)
    const fixed = openRom(buildRom(applyHacks(rom, wanted)))
    expect(detectHacks(fixed.bytes)).toEqual({ ...before, choices: wanted })
    expect(speedUpPiecesIn(fixed.bytes).length).toBeGreaterThanOrEqual(6)
  })
})
