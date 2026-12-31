import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, HackError, hackValueText, NO_HACKS, putRomBot, romBotOutdated, type HackChoices } from '../src/core/hacks'
import { ROM_BOT_CREDIT, ROM_BOT_LEVEL_AT, ROM_BOT_LEVELS, putRomBotLine, romBotGoals, romBotLineIn, romBotLineOffered, romBotOwnRom, romBotSize, romBotVersions, type RomBot } from '../src/core/rombot'
import { buildRom, openRom } from '../src/core/rom'
import { expectSameBytes } from './samebytes'
import { ALL_HACKS } from './allhacks'

// The ROM bot (src/core/rombot.ts): Match Viewer's ROM Bot 4.2 with the Difficulty line's code of 2026-12-31, and the six
// versions before it.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const read = (name: string) => new Uint8Array(readFileSync(path(name)))
const u32 = (rom: Uint8Array, at: number) => Buffer.from(rom.subarray(at, at + 4)).readUInt32BE(0)
const LEVELS = ['easy', 'medium', 'hard', 'expert'] as const
const TURN = 0x799e
// The current one's, as its README gives them.
const baseOf = (rom: Uint8Array) => u32(rom, TURN + 2) - 0xca
const goalsOf = (rom: Uint8Array) => (baseOf(rom) + 0xf56 + u32(rom, baseOf(rom) + 0xf56)) % 0x100000000
const CODE = 10348
const SIZE = CODE + 28230
const words = (rom: Uint8Array, places: number[]) => places.map((at) => (rom[at] << 8) | rom[at + 1])
// The Difficulty line's five counts in the menu: how far it scrolls (twice), past the last line, the last line printed and
// the arrow for more lines below.
const COUNTS = [0xf7758, 0xf7762, 0xf777a, 0xf7b44, 0xf7c08]

describe('the ROM bot patch', () => {
  it("is Match Viewer's two pieces, byte for byte", () => {
    const [{ code }, ...before] = romBotVersions()
    expect([code.length, crc32(code)]).toEqual([CODE, 0x3abf8de4])
    expect([romBotGoals().length, crc32(romBotGoals())]).toEqual([28230, 0x752b0652])
    expect(Buffer.from(code.subarray(0, 11)).toString('latin1')).toBe('ROMBOT94\x87\x01\x00')
    expect(romBotVersions().map(romBotSize)).toEqual([SIZE, 9926 + 28230, 9144 + 28230, 8260, 8200, 8126, 8120])
    // The six before it: before the Difficulty line's code, the Expert moves, the goals it follows, the second deke, the
    // penalty shot fix and the shootout fix.
    expect([before[0].code.length, crc32(before[0].code)]).toEqual([9926, 0xe362d022])
    expect(before.slice(1).map((version) => [version.code.length, createHash('sha1').update(version.code).digest('hex')])).toEqual([
      [9144, 'a9eb1bb14193e91bc42645437257b4fe9caea286'],
      [8260, '79b51bc437da5b9d7ded0eea68564a5d3c72c5b7'],
      [8200, 'be03a27c837315773e00327749e1af08c594e1ff'],
      [8126, '4913fe46d2d51c44742db76aaad19e24395901a0'],
      [8120, 'd5e76fe64d2dbfa48f725d86ff6bebc0dd3920df'],
    ])
  })

  it('names everyone the credit has to name', () => {
    for (const name of ['NHL94 Match Viewer', 'Abdul Ahmad', 'https://github.com/abdulahmad/NHL94Genesis', 'chaos', 'StaticEck', 'McMarkis (Mhopkinsinc)', 'Drezz', 'smozoma', 'kingraph', 'Expert moves by angryjay93, used with permission']) {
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
    const [now, before, four] = romBotVersions()
    const [behind, behindBefore, behind4] = [0x100000 + CODE, 0x100000 + 9926, 0x100000 + 9144]
    for (const [version, level, goalsAt, expected, line] of [
      [now, 'expert', behind, 0x485c5c47], [now, 'easy', behind, 0xdcc4d571], [now, 'medium', behind, 0x8a25f07b], [now, 'hard', behind, 0xba1c486a],
      [now, 'expert', 0x180000, 0x1ae7430f], [now, 'expert', behind, 0x13a28258, true],
      // The one before it, without the Difficulty line's code, which ROMs may keep.
      [before, 'expert', behindBefore, 0x10c4c9e8], [before, 'hard', behindBefore, 0xe284ddc5], [before, 'expert', 0x180000, 0xdf2b866a],
      // ROM Bot 4's, which ROMs may keep.
      [four, 'expert', behind4, 0xb545a62b], [four, 'easy', behind4, 0x1887ec3f], [four, 'expert', 0x180000, 0x253e47cb],
    ] as const) {
      const rom = new Uint8Array(0x200000).fill(0xff)
      rom.set(read('nhl94.bin'))
      putRomBot(rom, 0x100000, level, version, goalsAt)
      if (line) expect(putRomBotLine(rom, 0x100000)).toBe(true)
      // Their recipe: the header's end, the power-on check's call blanked and the checksum. (buildRom also clears the
      // check's own code, at $FFAC0, which nothing calls any more.)
      rom.set([0x00, 0x1f, 0xff, 0xff], 0x1a4)
      rom.set([0x4e, 0x71, 0x4e, 0x71, 0x4e, 0x71], 0x300)
      let sum = 0
      for (let at = 0x200; at < rom.length; at += 2) sum = (sum + ((rom[at] << 8) | rom[at + 1])) & 0xffff
      rom.set([sum >> 8, sum & 0xff], 0x18e)
      expect([level, crc32(rom)]).toEqual([level, expected])
    }
  })

  it('is found with its goals anywhere, and all of it comes out; without them it is not known', () => {
    const plain = applyHacks(openRom(read('nhl94.bin')), NO_HACKS)
    for (const [base, goalsAt] of [[0x120000, 0x180000], [0x180000, 0x120000]]) {
      const rom = new Uint8Array(0x200000).fill(0xff)
      rom.set(plain.bytes)
      putRomBot(rom, base, 'hard', undefined, goalsAt)
      expect(goalsOf(rom)).toBe(goalsAt)
      expect(detectHacks(rom)).toEqual({ choices: { ...NO_HACKS, romBot: 'hard' }, unknown: [] })
      const out = applyHacks({ ...plain, bytes: rom }, NO_HACKS)
      expect(out.bytes.subarray(0x100000).every((byte) => byte === 0xff)).toBe(true)
      rom[goalsAt + 100] ^= 1
      expect(detectHacks(rom.slice()).unknown).toEqual(['romBot'])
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

  it.each([1, 2, 3, 4, 5, 6])('knows the bot from %i versions ago, and replaces it, with the speed-up in too', (ago) => {
    const rom = openRom(read('nhl94.bin'))
    for (const choices of [{ ...NO_HACKS, romBot: 'medium' as const }, { ...NO_HACKS, romBot: 'hard' as const, speedUp: true }]) {
      const current = applyHacks(rom, choices)
      expect(romBotOutdated(current.bytes)).toBe(false)
      // As this editor made it: the earlier, shorter block where the current one is.
      const base = baseOf(current.bytes)
      const earlier = current.bytes.slice()
      earlier.fill(0xff, base, base + SIZE)
      putRomBot(earlier, base, choices.romBot, romBotVersions()[ago])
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
    for (const value of [1, 5, 0x7f]) {
      odd[base + ROM_BOT_LEVEL_AT] = value
      expect(detectHacks(odd.slice()).choices.romBot).toBe('expert')
    }
    expect(romBotOwnRom(on)).toBe(false)
    // Match Viewer's own ROMs: the version's top bit clear.
    const own = on.slice()
    own[base + 8] = 0x03
    expect(detectHacks(own).unknown).toEqual(['romBot'])
    expect(romBotOwnRom(own)).toBe(true)
    // Fighting's menu line has no place beside their Difficulty line; other options go in, and the bot stays.
    const project = openRom(own)
    expect(() => applyHacks(project, { ...detectHacks(own).choices, fighting: 'on' })).toThrow('its Difficulty line is where the Fighting line goes')
    const more = applyHacks(project, { ...detectHacks(own).choices, passFix: true }).bytes
    expect(detectHacks(more)).toMatchObject({ choices: { passFix: true }, unknown: ['romBot'] })
    expect(Buffer.from(more.subarray(base, base + SIZE)).equals(Buffer.from(own.subarray(base, base + SIZE)))).toBe(true)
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
    expect(goalsOf(all.bytes)).toBe(baseOf(all.bytes) + CODE)
    expect(baseOf(all.bytes) + SIZE).toBeLessThanOrEqual(0x1f9a00)
    // Without head bleeding and the speed-up, which go in after it: but for its own room and its seven places, the ROM is
    // the one without it.
    const rest = { ...ALL_HACKS, headBleeding: false, speedUp: false, romBotLine: false }
    const same = applyHacks(rom, rest).bytes.slice()
    const without = applyHacks(rom, { ...rest, romBot: 'off' }).bytes
    for (const [at, length] of [[TURN, 6], [0xad32, 6], [0x17fe0, 6], [0xf5aa, 4], [0xf702, 4], [0xf73a, 4], [0xfbbb0, 4]]) same.set(without.subarray(at, at + length), at)
    const base = baseOf(applyHacks(rom, rest).bytes)
    same.fill(0xff, base, base + SIZE)
    expectSameBytes(same, without)
  })

  it('keeps an earlier version where the current one, or the speed-up after it, has no room', () => {
    // How much room is left after the original game's end: enough for 3.3 and the speed-up only, then for the current
    // bot but not the speed-up too, then for both. And with ROM Bot 4: for it and the speed-up only, then for the current.
    const [, , four, three] = romBotVersions()
    for (const [version, room, stays] of [
      [three, 20000, true], [three, SIZE + 1000, true], [three, SIZE + 6000, false],
      [four, SIZE + 5000, true], [four, SIZE + 6000, false],
    ] as const) {
      const bytes = new Uint8Array(0x200000).fill(0xff)
      bytes.set(read('nhl94.bin'))
      bytes.fill(0, 0x100000, 0x200000 - room)
      const plain = applyHacks(openRom(bytes), NO_HACKS)
      const had = plain.bytes.slice()
      putRomBot(had, 0x200000 - room + 4, 'medium', version)
      const rom = openRom(buildRom({ ...plain, bytes: had }))
      const choices = { ...NO_HACKS, romBot: 'easy' as const, speedUp: true }
      const done = applyHacks(rom, choices)
      expect([room, romBotOutdated(done.bytes)]).toEqual([room, stays])
      // With the least room, what fills this ROM is where the fighting patch goes, with or without the bot.
      expect(detectHacks(done.bytes)).toEqual({ choices, unknown: detectHacks(plain.bytes).unknown })
      expectSameBytes(applyHacks(done, choices).bytes, done.bytes)
      expectSameBytes(buildRom(applyHacks(done, NO_HACKS)), buildRom(plain))
    }
  })

  it('gets its Difficulty line in either menu, below the Fighting line, and gives the menu back', () => {
    const rom = openRom(read('nhl94.bin'))
    const saved = (choices: HackChoices, from = rom) => openRom(buildRom(applyHacks(from, choices)))
    const bot = { ...NO_HACKS, romBot: 'medium' as const }
    // Every way through: the line on and off, fighting on and off under it, with the speed-up over it all. Each step's ROM
    // is read back, and is the one the same choices give from the original game.
    let last = rom
    for (const [choices, place, counts] of [
      [{ ...bot, romBotLine: true }, 0x12, [4, 4, 0x14, 0x12, 4]],
      [{ ...bot, romBotLine: true, fighting: 'on' }, 0x14, [5, 5, 0x16, 0x14, 5]],
      [{ ...bot, romBotLine: true, romBot: 'original', fighting: 'arcade', practiceMode: true, speedUp: true }, 0x14, [5, 5, 0x16, 0x14, 5]],
      [{ ...bot, fighting: 'arcade' }, 0x12, [4, 4, 0x14, 0x14, 4]],
      [{ ...bot, romBotLine: true, fighting: 'off' }, 0x14, [5, 5, 0x16, 0x14, 5]],
      [{ ...bot, romBotLine: true, romBot: 'expert' }, 0x12, [4, 4, 0x14, 0x12, 4]],
      [bot, 0x12, [3, 3, 0x12, 0x10, 3]],
    ] as [HackChoices, number, number[]][]) {
      last = saved(choices, last)
      const base = baseOf(last.bytes)
      expect(detectHacks(last.bytes)).toEqual({ choices, unknown: [] })
      expect(romBotLineIn(last.bytes)).toBe(choices.romBotLine)
      expect(last.bytes[base + ROM_BOT_LEVEL_AT]).toBe(ROM_BOT_LEVELS[choices.romBot as 'easy'] + (choices.romBotLine ? 0x80 : 0))
      expect(words(last.bytes, COUNTS)).toEqual(counts)
      expect(last.bytes[base + 0x1a8]).toBe(place)
      expectSameBytes(applyHacks(last, choices).bytes, last.bytes)
      if (choices.fighting === 'none') expectSameBytes(buildRom(last).subarray(0, 0x100000), buildRom(saved(choices)).subarray(0, 0x100000))
    }
    expectSameBytes(applyHacks(last, NO_HACKS).bytes.subarray(0x200, 0x100000), openRom(buildRom(rom)).bytes.subarray(0x200, 0x100000))
  })

  it('puts its Difficulty line over an earlier version too, and only into a menu it knows', () => {
    const rom = openRom(read('nhl94.bin'))
    const line = { ...NO_HACKS, romBot: 'hard' as const, romBotLine: true }
    const current = applyHacks(rom, { ...line, romBotLine: false })
    const earlier = current.bytes.slice()
    const base = baseOf(earlier)
    earlier.fill(0xff, base, base + SIZE)
    putRomBot(earlier, base, 'hard', romBotVersions()[1])
    expectSameBytes(buildRom(applyHacks({ ...current, bytes: earlier }, line)), buildRom(applyHacks(rom, line)))
    // Starting on Original, the bot needs the line to be turned on.
    expect(() => applyHacks(rom, { ...line, romBot: 'original', romBotLine: false })).toThrow(HackError)
    // One of the ten places as neither menu has it: the line is refused, and the bot goes in without it.
    const other = rom.bytes.slice()
    other[0xf7c09] = 7
    expect([romBotLineOffered(rom.bytes), romBotLineOffered(other)]).toEqual([true, false])
    const project = { ...rom, bytes: other }
    expect(() => applyHacks(project, line)).toThrow("Difficulty line can't go into this ROM")
    expect(detectHacks(applyHacks(project, { ...line, romBotLine: false }).bytes).choices).toMatchObject({ romBot: 'hard', romBotLine: false })
    // The line in, and one of its places changed: the bot is not known, and stays.
    const broken = applyHacks(rom, line).bytes.slice()
    broken[0xf7c09] = 7
    expect(detectHacks(broken).unknown).toContain('romBot')
  })

  it('is refused where there is no room, and the ROM stays as it was', () => {
    const rom = new Uint8Array(0x200000).fill(0xff)
    rom.set(read('nhl94.bin'))
    rom[0x200000 - 37000] = 0
    const full = openRom(rom)
    const before = full.bytes.slice()
    expect(() => applyHacks(full, { ...NO_HACKS, romBot: 'expert' })).toThrow(HackError)
    expect(() => applyHacks(full, { ...NO_HACKS, romBot: 'expert' })).toThrow(/ROM bot needs 38 KB/)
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
    // Fighting goes in with it too: it is moved out of the patch's way (it can lie over $1F9A00 without fighting).
    const fights = { ...before.choices, romBot: 'hard' as const, fighting: 'off' as const }
    if (before.choices.fighting === 'none' && !before.unknown.includes('fighting')) expect(detectHacks(applyHacks(on, fights).bytes)).toEqual({ ...before, choices: fights })
    const out = applyHacks(on, before.choices)
    // The header has the longer ROM's end where it grew.
    expectSameBytes(out.bytes.subarray(0x200, same.bytes.length), openRom(buildRom(same)).bytes.subarray(0x200))
  })
})
