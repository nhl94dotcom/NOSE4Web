import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, HackError, hackValueText, NO_HACKS, putRomBot, romBotOutdated, romBotOwnRom } from '../src/core/hacks'
import { ROM_BOT_CREDIT, ROM_BOT_LEVEL_AT, ROM_BOT_LEVELS, romBotCode, romBotVersions, type RomBot } from '../src/core/rombot'
import { buildRom, openRom } from '../src/core/rom'
import { expectSameBytes } from './samebytes'
import { ALL_HACKS } from './allhacks'

// The ROM bot (src/core/rombot.ts): Match Viewer's patch of 2026-12-24.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const read = (name: string) => new Uint8Array(readFileSync(path(name)))
const u32 = (rom: Uint8Array, at: number) => Buffer.from(rom.subarray(at, at + 4)).readUInt32BE(0)
const LEVELS = ['easy', 'medium', 'hard', 'expert'] as const
const TURN = 0x799e
const baseOf = (rom: Uint8Array) => u32(rom, TURN + 2) - 0xc0

describe('the ROM bot patch', () => {
  it("is Match Viewer's block, byte for byte", () => {
    const code = romBotCode()
    expect(code.length).toBe(8260)
    expect(crc32(code)).toBe(0x630a1059)
    expect(Buffer.from(code.subarray(0, 11)).toString('latin1')).toBe('ROMBOT94\x83\x01\x00')
    // With the three before it: before the second deke, the penalty shot fix and the shootout fix.
    expect(romBotVersions().map((version) => [version.length, createHash('sha1').update(version).digest('hex')])).toEqual([
      [8260, '79b51bc437da5b9d7ded0eea68564a5d3c72c5b7'],
      [8200, 'be03a27c837315773e00327749e1af08c594e1ff'],
      [8126, '4913fe46d2d51c44742db76aaad19e24395901a0'],
      [8120, 'd5e76fe64d2dbfa48f725d86ff6bebc0dd3920df'],
    ])
  })

  it('names everyone the credit has to name', () => {
    for (const name of ['NHL94 Match Viewer', 'Abdul Ahmad', 'https://github.com/abdulahmad/NHL94Genesis', 'chaos', 'StaticEck', 'McMarkis (Mhopkinsinc)', 'Drezz', 'smozoma', 'kingraph']) {
      expect(ROM_BOT_CREDIT).toContain(name)
    }
    const readme = readFileSync(fileURLToPath(new URL('../README.md', import.meta.url)), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')
    expect(readme).toContain(ROM_BOT_CREDIT)
  })

  it('has the levels in words', () => {
    expect((['off', ...LEVELS] as RomBot[]).map((romBot) => hackValueText('romBot', { ...NO_HACKS, romBot }))).toEqual(['off', 'easy', 'medium', 'hard', 'expert'])
  })
})

describe.skipIf(!existsSync(path('nhl94.bin')))('the ROM bot in the original game', () => {
  it("gives the ROMs Match Viewer's patch makes, by their CRC32s", () => {
    const expected = { expert: 0x2e2874d7, easy: 0xbab0fde1, medium: 0xec51d8eb, hard: 0xdc6860fa }
    for (const level of LEVELS) {
      const rom = new Uint8Array(0x200000).fill(0xff)
      rom.set(read('nhl94.bin'))
      putRomBot(rom, 0x100000, level)
      // Their recipe: the header's end, the power-on check's call blanked and the checksum. (buildRom also clears the
      // check's own code, at $FFAC0, which nothing calls any more.)
      rom.set([0x00, 0x1f, 0xff, 0xff], 0x1a4)
      rom.set([0x4e, 0x71, 0x4e, 0x71, 0x4e, 0x71], 0x300)
      let sum = 0
      for (let at = 0x200; at < rom.length; at += 2) sum = (sum + ((rom[at] << 8) | rom[at + 1])) & 0xffff
      rom.set([sum >> 8, sum & 0xff], 0x18e)
      expect([level, crc32(rom)]).toEqual([level, expected[level]])
    }
  })

  it('goes in at each level, is read back, changes level and comes out whole', () => {
    const rom = openRom(read('nhl94.bin'))
    expect(detectHacks(rom.bytes).choices.romBot).toBe('off')
    let last = rom
    for (const level of LEVELS) {
      last = openRom(buildRom(applyHacks(last, { ...NO_HACKS, romBot: level })))
      expect(detectHacks(last.bytes)).toEqual({ choices: { ...NO_HACKS, romBot: level }, unknown: [] })
      const base = baseOf(last.bytes)
      expect([base % 2, last.bytes[base + ROM_BOT_LEVEL_AT]]).toEqual([0, ROM_BOT_LEVELS[level]])
      // The same as put into the original game straight away.
      expectSameBytes(buildRom(last), buildRom(applyHacks(rom, { ...NO_HACKS, romBot: level })), level)
    }
    const out = applyHacks(last, NO_HACKS)
    expectSameBytes(out.bytes.subarray(0x200, rom.bytes.length), openRom(buildRom(rom)).bytes.subarray(0x200))
    expect(out.bytes.subarray(rom.bytes.length).every((byte) => byte === 0xff)).toBe(true)
  })

  it.each([1, 2, 3])('knows the bot from %i versions ago, and replaces it, with the speed-up in too', (ago) => {
    const rom = openRom(read('nhl94.bin'))
    for (const choices of [{ ...NO_HACKS, romBot: 'medium' as const }, { ...NO_HACKS, romBot: 'hard' as const, speedUp: true }]) {
      const current = applyHacks(rom, choices)
      expect(romBotOutdated(current.bytes)).toBe(false)
      // As this editor made it: the earlier, shorter block where the current one is.
      const base = baseOf(current.bytes)
      const earlier = current.bytes.slice()
      earlier.fill(0xff, base, base + romBotCode().length)
      earlier.set(romBotVersions()[ago], base)
      earlier[base + ROM_BOT_LEVEL_AT] = ROM_BOT_LEVELS[choices.romBot]
      const opened = openRom(buildRom({ ...current, bytes: earlier }))
      expect(detectHacks(opened.bytes)).toEqual({ choices, unknown: [] })
      expect(romBotOutdated(opened.bytes)).toBe(true)
      // The page's button applies the same choices again.
      const fixed = applyHacks(opened, choices)
      expect(romBotOutdated(fixed.bytes)).toBe(false)
      expect(detectHacks(fixed.bytes)).toEqual({ choices, unknown: [] })
      expectSameBytes(buildRom(fixed), buildRom(current))
      expectSameBytes(buildRom(applyHacks(opened, NO_HACKS)), buildRom(applyHacks(current, NO_HACKS)))
    }
  })

  it('reads any other level as Expert, and leaves alone what is not its own', () => {
    const on = applyHacks(openRom(read('nhl94.bin')), { ...NO_HACKS, romBot: 'easy' }).bytes
    const base = baseOf(on)
    const odd = on.slice()
    for (const value of [1, 5, 0xff]) {
      odd[base + ROM_BOT_LEVEL_AT] = value
      expect(detectHacks(odd.slice()).choices.romBot).toBe('expert')
    }
    expect(romBotOwnRom(on)).toBe(false)
    // Match Viewer's own ROMs: the version's top bit clear.
    const own = on.slice()
    own[base + 8] = 0x03
    expect(detectHacks(own).unknown).toEqual(['romBot'])
    expect(romBotOwnRom(own)).toBe(true)
    // One of its places changed.
    const part = on.slice()
    part.set([0xb0, 0x78, 0xc3, 0x2a], 0xf702)
    expect(detectHacks(part).unknown).toEqual(['romBot'])
    expect(romBotOwnRom(part)).toBe(false)
  })

  it('goes in with every other hack, below the switched save memory, and leaves the others where they were', () => {
    const rom = openRom(read('nhl94.bin'))
    const all = applyHacks(rom, ALL_HACKS)
    expect(detectHacks(all.bytes)).toEqual({ choices: ALL_HACKS, unknown: [] })
    expect(baseOf(all.bytes) + romBotCode().length).toBeLessThanOrEqual(0x1f9a00)
  })

  it('is refused where there is no room, and the ROM stays as it was', () => {
    const rom = new Uint8Array(0x200000).fill(0xff)
    rom.set(read('nhl94.bin'))
    rom[0x200000 - 8000] = 0
    const full = openRom(rom)
    const before = full.bytes.slice()
    expect(() => applyHacks(full, { ...NO_HACKS, romBot: 'expert' })).toThrow(HackError)
    expect(() => applyHacks(full, { ...NO_HACKS, romBot: 'expert' })).toThrow(/ROM bot needs 8 KB/)
    expectSameBytes(full.bytes, before)
  })
})

const LEAGUES = [
  'CDL_Season_12.bin', 'CDL_dynasty_03_FINAL.bin', 'DPWM3RegularSeason.bin', 'GDL_Season4.bin', 'IDL5_v02.bin', 'RGDL_S01_FINAL.bin',
  '2on2_update.bin', 'NHL94 3vs3 [Spring 2006 GENS].bin', 'NHL941on1.bin', 'nhl94juiced.bin', 'nhl94capitalism2.bin', 'NHL2008.bin',
].filter((name) => existsSync(path(name)))
describe.skipIf(LEAGUES.length === 0)('the ROM bot in league ROMs', () => {
  // Numbered, so that no ROM's name appears in the test results.
  it.each(LEAGUES.map((name, n) => [n + 1, name] as const))('ROM %i: goes in and comes out', (_, name) => {
    const rom = openRom(read(name))
    const before = detectHacks(rom.bytes)
    expect([before.choices.romBot, before.unknown.includes('romBot')]).toEqual(['off', false])
    const same = applyHacks(rom, before.choices)
    const on = openRom(buildRom(applyHacks(rom, { ...before.choices, romBot: 'hard' })))
    expect(detectHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, romBot: 'hard' } })
    const out = applyHacks(on, before.choices)
    // The header has the longer ROM's end where it grew.
    expectSameBytes(out.bytes.subarray(0x200, same.bytes.length), openRom(buildRom(same)).bytes.subarray(0x200))
  })
})
