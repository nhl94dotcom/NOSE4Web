import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { snesHackSheet } from '../src/core/hacksheet'
import { buildRom, openRom } from '../src/core/rom'
import { fixSnesChecksum } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, SNES_AMOUNTS, SNES_HACKS, SnesHackError, snesAmountText, withSnesHackChoice, type SnesAmount, type SnesHack } from '../src/core/sneshacks'
import { SNES_ROM_BOT_CREDIT, SNES_ROM_BOT_LEVEL_AT, SNES_ROM_BOT_SWITCH_AT, SNES_ROM_BOT_TEXTS, snesRomBotIn, snesRomBotMarker, snesRomBotPieces, snesRomBotSize, withoutSnesRomBot, withSnesRomBot } from '../src/core/snesrombot'
import { expectSameBytes } from './samebytes'

// The SNES ROM bot (src/core/snesrombot.ts): Match Viewer's package of 2026-12-27, ROM Bot 4.
const folder = fileURLToPath(new URL('../../', import.meta.url))
const read = (name: string) => new Uint8Array(readFileSync(folder + name))
const open = (name: string) => openRom(read(name))
const crc = (bytes: Uint8Array) => (crc32(bytes) >>> 0).toString(16).toUpperCase().padStart(8, '0')
const offset = (address: number) => ((address >> 16) & 0x7f) * 0x8000 + (address & 0x7fff)

// Match Viewer's own ROMs with it on: the ROM before, theirs, and where they put the pieces.
const THEIRS: [string, string, string, string, number[]][] = [
  ['World Cup', '1996 World Cup of Hockey_20261205.smc', 'A5A4B030', '107D6525', [0xa58010, 0x81ba2b, 0xa0ba9f, 0xb2a864]],
  ['2026-12', 'nhl94snes_SA1_2026-12.sfc', 'EC8ABAAB', 'B47D0851', [0xb58010, 0x81ba2b, 0xa0ba9f, 0xb4bbc1]],
  ['60 fps league', 'SA1_60fps_league.smc', '5BCDB354', '4F8308E8', [0xa58010, 0xa0a68a, 0xa390c7, 0xa48010]],
  ['nhl94_2026', 'nhl94_2026.sfc', '0CC763EA', 'B7AC8B36', [0xb58010, 0xa0ad73, 0xb49bd5, 0xa390c7]],
  ['original SA-1', 'nhl94_SA1_Original.sfc', 'D0012A3D', 'E9A70CA0', [0xa58010, 0xa0a666, 0xa390c7, 0xa48010]],
  ['classic', 'nhl94_2026_classic.sfc', 'EDAA3613', '7CA4F13D', [0xbd8010, 0xb98010, 0xa0ad73, 0xb78010]],
]
const BUILDS = THEIRS.filter(([, name]) => existsSync(folder + name))
const AMOUNTS: Partial<Record<SnesAmount, number>> = {
  hitEnergy: 204, holdEnergy: 102, injuryBonus: 6, penaltyTime: 45, injuries: 1, referees: 1, seasonShootout: 1, threeOnThree: 1, fightTime: 200, threeStars: 1, goalieHold: 100, diveHold: 8, goalieWidth: 44,
  goalieOut: 235, goalieLine: 190, speedBurst: 40, turnRate: 150, puckFriction: 8, lineBoxSeconds: 8, instigator: 1, fightInjuries: 1, goalieLetThrough: 5,
}

describe('the SNES ROM bot', () => {
  it("has Match Viewer's pieces, and their credit wherever it is shown", () => {
    expect(snesRomBotPieces().map(crc)).toEqual(['C9D12D9B', 'A7D0660C', '4AE0419A', 'C71DDDD7'])
    // The versions before: 3.3, 3.2 and 3.1.
    expect(snesRomBotPieces(1).map(crc)).toEqual(['D3277817', 'A7D0660C', '4AE0419A', 'C71DDDD7'])
    expect(snesRomBotPieces(2).map(crc)).toEqual(['9F4AC7B9', 'A7D0660C', '4AE0419A', 'C71DDDD7'])
    expect(snesRomBotPieces(3).map(crc)).toEqual(['4A9BCE45', 'A7D0660C', '4AE0419A', '964B990F'])
    expect([0, 1, 2, 3].map((n) => snesRomBotSize(n))).toEqual([17527, 17877, 17761, 17471])
    const main = snesRomBotPieces()[0]
    expect(Buffer.from(main.subarray(0, 8)).toString('latin1')).toBe('ROMBOT94')
    expect([main[SNES_ROM_BOT_SWITCH_AT], main[SNES_ROM_BOT_LEVEL_AT]]).toEqual([1, 0])
    for (const name of ['Match Viewer', 'Abdul Ahmad', 'McMarkis', 'chaos', 'StaticEck', 'Drezz', 'smozoma', 'kingraph']) expect(SNES_ROM_BOT_CREDIT).toContain(name)
    const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8').replace(/\*\*/g, '').replace(/\s+/g, ' ')
    expect(readme).toContain(SNES_ROM_BOT_CREDIT)
    expect(SNES_ROM_BOT_TEXTS).toEqual(['Off', 'Easy', 'Medium', 'Hard', 'Expert'])
    expect([0, 1, 2, 3, 4].map((level) => snesAmountText('romBot', level))).toEqual(['off', 'easy', 'medium', 'hard', 'expert'])
  })

  it.skipIf(!existsSync(folder + 'NHL94.smc'))('is not offered on the 1 MB game', () => {
    const rom = open('NHL94.smc')
    const state = detectSnesHacks(rom.bytes)
    expect(state.notOffered?.romBot).toMatch(/SA-1/)
    expect(state.unknown).not.toContain('romBot')
    expect(() => applySnesHacks(rom, { romBot: true })).toThrow(SnesHackError)
    expectSameBytes(applySnesHacks(rom, { romBot: false }, false, { romBot: 0 }).bytes, rom.bytes)
  })
})

describe.skipIf(BUILDS.length === 0)('the SNES ROM bot in the SA-1 builds', () => {
  it.each(BUILDS)("%s: the same bytes as Match Viewer's own ROM", (_, name, before, theirs, places) => {
    const rom = read(name)
    expect(crc(rom)).toBe(before)
    const on = withSnesRomBot(rom, 4, () => -1, places.map(offset))
    if (typeof on === 'string') throw new Error(on)
    fixSnesChecksum(on)
    expect(crc(on)).toBe(theirs)
    expect(snesRomBotIn(on)).toMatchObject({ version: 0, level: 4, pieces: places.map(offset) })
    // Read as ours, and everything else in the ROM read as without it.
    const plain = detectSnesHacks(rom)
    const state = detectSnesHacks(on)
    expect(state).toEqual({ ...plain, choices: { ...plain.choices, romBot: true }, amounts: { ...plain.amounts, romBot: 4 } })
  })

  // Where this editor puts it, by the ROM made; and Match Viewer's own ROMs with 3.3 and 3.2 (at the places in THEIRS) are
  // known, and become that ROM.
  it.each(BUILDS)('%s: replaces 3.3 and 3.2', (label, name, _, __, places) => {
    const made: Record<string, [string, string, string]> = {
      'World Cup': ['A4E06613', 'F2E7BDE8', 'CC898AF3'],
      '2026-12': ['419EBA16', '0231AD93', 'A3CC6E6B'],
      '60 fps league': ['FD759D88', '25F14DDE', '2E15AA98'],
      nhl94_2026: ['D8A781FD', '2C76C88D', 'DF8C7944'],
      'original SA-1': ['E1EA104F', '5183CBC0', '95E10F2C'],
      classic: ['A8BD4E16', '2A1D8660', '9FFC5203'],
    }
    const now = buildRom(applySnesHacks(open(name), {}, false, { romBot: 4 }))
    expect(crc(now)).toBe(made[label][0])
    for (const version of [1, 2]) {
      const bytes = withSnesRomBot(read(name), 4, () => -1, places.map(offset), version)
      if (typeof bytes === 'string') throw new Error(bytes)
      fixSnesChecksum(bytes)
      expect(crc(bytes)).toBe(made[label][version])
      const earlier = openRom(bytes)
      expect(snesRomBotIn(earlier.bytes)).toMatchObject({ version, level: 4 })
      expect(detectSnesHacks(earlier.bytes).vaultVersions).toContain('romBot')
      expectSameBytes(buildRom(applySnesHacks(earlier, { romBot: true }, true)), now)
    }
  })

  // The ROMs this site made with 3.1, which Match Viewer had passed: known by their CRC32s.
  const EARLIER: Record<string, [string, number[]]> = {
    'World Cup': ['7B8D9EFF', [0xb9acbe, 0x81ba2b, 0xa0ba9f, 0xb2a864]],
    '2026-12': ['4E91D094', [0xa3beaa, 0x81ba2b, 0xa0ba9f, 0xb4bbc1]],
  }
  it.each(BUILDS.filter(([label]) => label in EARLIER))('%s: knows 3.1, and replaces it at the same level', (label, name) => {
    const [was, places] = EARLIER[label]
    const rom = open(name)
    for (const level of [4, 2]) {
      const bytes = withSnesRomBot(rom.bytes, level, () => -1, places.map(offset), 3)
      if (typeof bytes === 'string') throw new Error(bytes)
      const built = buildRom({ ...rom, bytes: bytes as typeof rom.bytes })
      if (level === 4) expect(crc(built)).toBe(was)
      const earlier = openRom(built)
      expect(snesRomBotIn(earlier.bytes)).toMatchObject({ version: 3, level, pieces: places.map(offset) })
      const plain = detectSnesHacks(rom.bytes)
      expect(detectSnesHacks(earlier.bytes)).toEqual({ ...plain, vaultVersions: [...plain.vaultVersions!, 'romBot'], choices: { ...plain.choices, romBot: true }, amounts: { ...plain.amounts, romBot: level } })
      // The page's button, and any other Apply; and off.
      const now = buildRom(applySnesHacks(rom, {}, false, { romBot: level }))
      const replaced = applySnesHacks(earlier, { romBot: true }, true)
      expectSameBytes(buildRom(replaced), now)
      expectSameBytes(applySnesHacks(earlier, {}).bytes, replaced.bytes)
      expect(detectSnesHacks(now).vaultVersions).toEqual(plain.vaultVersions)
      expectSameBytes(buildRom(applySnesHacks(earlier, { romBot: false })), buildRom(rom))
    }
  })

  it.each(BUILDS)('%s: every level goes in, comes out and changes, and the rest of the ROM is read the same', (_, name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect([before.choices.romBot, before.unknown.includes('romBot'), before.notOffered?.romBot]).toEqual([false, false, undefined])
    let last = rom
    for (const [level, byte] of [[1, 2], [2, 3], [3, 4], [4, 0]]) {
      last = applySnesHacks(last, {}, false, { romBot: level })
      const bot = snesRomBotIn(last.bytes)
      if (typeof bot === 'string') throw new Error(bot)
      expect([bot.level, last.bytes[bot.pieces[0] + SNES_ROM_BOT_LEVEL_AT]]).toEqual([level, byte])
      // Each piece in one bank, in room the ROM did not use.
      bot.pieces.forEach((at, n) => {
        expect(at >> 15).toBe((at + snesRomBotSize(n) - 1) >> 15)
        expect(rom.bytes.subarray(at - 1, at + snesRomBotSize(n)).every((byte) => byte === 0xff)).toBe(true)
      })
      expectSameBytes(last.bytes, applySnesHacks(rom, {}, false, { romBot: level }).bytes)
    }
    // On without a level is Expert.
    expectSameBytes(applySnesHacks(rom, { romBot: true }).bytes, last.bytes)
    // Built and opened again: the same teams, settings and other readings.
    const again = openRom(buildRom(last))
    const plain = openRom(buildRom(rom))
    expect(detectSnesHacks(again.bytes).amounts?.romBot).toBe(4)
    expect(again.teams).toEqual(plain.teams)
    expect(again.settings).toEqual(plain.settings)
    expect(again.rinkPalette).toEqual(plain.rinkPalette)
    expectSameBytes(buildRom(applySnesHacks(again, { romBot: false })), buildRom(plain))
    const text = JSON.stringify(snesHackSheet(last.bytes, 'x'))
    expect(text).toContain('at the Expert level')
    expect(text).toContain('Match Viewer')
    expect(() => applySnesHacks(rom, {}, false, { romBot: 5 })).toThrow(/0 to 4/)
  })

  // The three that differ most; the other three have the same code as one of these, and passed when this was written.
  it.each(BUILDS.filter(([label]) => ['World Cup', '2026-12', 'classic'].includes(label)))('%s: goes with every other hack, whichever goes in first', { timeout: 180_000 }, (label, name) => {
    const rom = open(name)
    const start = detectSnesHacks(rom.bytes)
    // All the others this ROM takes together, those with an amount at one that is not the original's: the later of each
    // pair that cannot both be on, as withSnesHackChoice has it. The QR code needs 26 KB in one bank, which the classic
    // ROM does not have with or without the bot.
    const noRoom: SnesHack[] = label === 'classic' ? ['boxScoreQr', 'boxScoreQrAfter'] : []
    if (noRoom.length > 0) expect(() => applySnesHacks(rom, { boxScoreQr: true })).toThrow(SnesHackError)
    const others = SNES_HACKS.filter((hack) => hack !== 'romBot' && !start.choices[hack] && !start.unknown.includes(hack) && !start.notOffered?.[hack] && !noRoom.includes(hack))
    const wanted = others.reduce((choices, hack) => withSnesHackChoice(choices, hack, true), start.choices)
    const all = applySnesHacks(rom, wanted, false, Object.fromEntries(SNES_AMOUNTS.filter((hack) => wanted[hack] && !start.choices[hack]).map((hack) => [hack, AMOUNTS[hack]])))
    const state = detectSnesHacks(all.bytes)
    expect(state.choices).toEqual(wanted)
    expect(state.unknown).toEqual(start.unknown)
    // Only the earlier of a pair is left out.
    expect(['hotColdFix', 'seasonOvertime', 'barrPick', 'giveawaysShown']).toEqual(expect.arrayContaining(others.filter((hack) => !state.choices[hack])))
    const after = applySnesHacks(all, {}, false, { romBot: 2 })
    const both = detectSnesHacks(after.bytes)
    expect(both).toEqual({ ...state, choices: { ...state.choices, romBot: true }, amounts: { ...state.amounts, romBot: 2 } })
    expectSameBytes(applySnesHacks(after, { romBot: false }).bytes, all.bytes)
    // The bot first, then the others with it in: the same choices, and the same ROM without it.
    const first = applySnesHacks(applySnesHacks(rom, {}, false, { romBot: 2 }), { ...state.choices, romBot: undefined }, false, { ...state.amounts, romBot: undefined })
    expect(detectSnesHacks(first.bytes)).toEqual(both)
    expectSameBytes(applySnesHacks(first, { romBot: false }).bytes, applySnesHacks(rom, state.choices, false, state.amounts).bytes)
  })

  it('leaves anything else in its places alone, and says when there is no room', () => {
    const rom = open(BUILDS[0][1])
    const on = applySnesHacks(rom, { romBot: true })
    // Another version of the bot (a byte of it changed), such as Match Viewer's own ROMs: not ours to change.
    const other = on.bytes.slice()
    const bot = snesRomBotIn(on.bytes)
    if (typeof bot === 'string') throw new Error(bot)
    other[bot.pieces[0] + 8]++
    expect(snesRomBotIn(other)).toBe('other')
    expect(snesRomBotMarker(other)).toBe(true)
    expect(snesRomBotMarker(rom.bytes)).toBe(false)
    expect(detectSnesHacks(other).unknown).toContain('romBot')
    expect(() => applySnesHacks({ ...rom, bytes: other }, { romBot: false })).not.toThrow()
    expect(() => applySnesHacks({ ...rom, bytes: other }, {}, false, { romBot: 2 })).toThrow(/other code in its place/)
    expect(withoutSnesRomBot(other)).toBe(other)
    // A place of its own changed.
    const place = on.bytes.slice()
    place[bot.hooks[6].at] ^= 1
    expect(snesRomBotIn(place)).toBe('other')
    expect(withSnesRomBot(rom.bytes, 1, () => -1)).toBe('room')
    // Every bank's room filled: nothing half done.
    const full = { ...rom, bytes: rom.bytes.slice() }
    for (let i = 0; i < full.bytes.length; i += 0x2000) if (full.bytes[i] === 0xff && full.bytes[i + 1] === 0xff) full.bytes[i] = 0
    expect(() => applySnesHacks(full, { romBot: true })).toThrow(/70 KB/)
  })
})
