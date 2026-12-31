import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { loRomOffset } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, SnesHackError, withRecommendedSnesFixes, type SnesHack } from '../src/core/sneshacks'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const SA1 = ['nhl94snes_SA1.sfc', 'nhl94_2026.sfc', 'SA1_60fps_league.smc', '1996 World Cup of Hockey.smc', 'nhl94snes_SA1_2026-12.sfc'].filter((name) => existsSync(path(name)))
const OTHERS = ['NHL94.smc', 'nhl94snes_2026.sfc'].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const same = (a: RomProject, b: RomProject) => Buffer.compare(buildRom(a), buildRom(b))
const hex = (rom: Uint8Array, at: number, n: number) => Buffer.from(rom.subarray(at, at + n)).toString('hex')
// SA1Mul16U (jsr SA1MulU16 / sta r2 / stx r2+2 / ply / rtl) and the start of SA1Mul16x8U.
const MUL = /20....8508860a7a6b489829ff00a86820....8508860a7a6b/

describe.skipIf(!SA1.length)('the computer goalie save fix (SA-1)', () => {
  it.each(SA1)('SA1Mul16U leaves the high word in A and carry clear, and it comes out, in %s', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.choices.sa1GoalieFix).toBe(false)
    expect(before.unknown).not.toContain('sa1GoalieFix')
    expect(before.notOffered?.sa1GoalieFix).toBeUndefined()
    const found = MUL.exec(hex(rom.bytes, 0, rom.bytes.length))!
    expect(found.index % 2).toBe(0)
    const site = found.index / 2 + 3

    const on = applySnesHacks(rom, { sa1GoalieFix: true })
    // jsl, then the ply / rtl as they were.
    expect(on.bytes[site]).toBe(0x22)
    expect(hex(on.bytes, site + 4, 2)).toBe('7a6b')
    // sta r2 / stx r2+2 / txa / clc / rtl
    const code = loRomOffset(on.bytes[site + 3], on.bytes[site + 1] | (on.bytes[site + 2] << 8))
    expect(hex(on.bytes, code, 7)).toBe('8508860a8a186b')
    expect(hex(rom.bytes, code, 7)).toBe('ff'.repeat(7))
    const changed = [...on.bytes.keys()].filter((i) => on.bytes[i] !== rom.bytes[i])
    expect(changed.every((i) => (i >= site && i < site + 4) || (i >= code && i < code + 7))).toBe(true)

    const after = detectSnesHacks(reopen(on).bytes)
    expect(after.choices).toEqual({ ...before.choices, sa1GoalieFix: true })
    expect(after.unknown).toEqual(before.unknown)
    expect(same(applySnesHacks(reopen(on), { sa1GoalieFix: false }), rom)).toBe(0)
  })

  // On a league's ROM with many hacks in already; snessixtyfps.test.ts has the two together on nhl94snes_SA1.sfc.
  it.each(SA1.filter((name) => name === '1996 World Cup of Hockey.smc'))('goes with the SA-1 timing fixes, either way round, in %s', (name) => {
    const rom = open(name)
    const timing = { sixtyFpsFixes: true, puckFrictionFix: true }
    const a = applySnesHacks(reopen(applySnesHacks(rom, timing)), { sa1GoalieFix: true })
    const b = applySnesHacks(reopen(applySnesHacks(rom, { sa1GoalieFix: true })), timing)
    for (const p of [a, b]) {
      expect(detectSnesHacks(reopen(p).bytes).choices).toMatchObject({ ...timing, sa1GoalieFix: true })
      expect(same(applySnesHacks(reopen(p), { sixtyFpsFixes: false, puckFrictionFix: false, sa1GoalieFix: false }), rom)).toBe(0)
    }
  })

  // Its code is 7 bytes, and the blocked shots row's table ends in 8 of $FF, which are not free room.
  it("leaves the end of the blocked shots row's table alone, with the bank it goes in filled to it", () => {
    const rom = open(SA1[0])
    const more = { thirtySecondPeriods: true, extraAttackerFix: true, noSkatingDrain: true, giveaways: true, blockedShots: true, blockedShotsShown: true, puckFrictionFix: true }
    const without = applySnesHacks(rom, more)
    for (const on of [applySnesHacks(rom, { ...more, sa1GoalieFix: true }), applySnesHacks(reopen(without), { sa1GoalieFix: true })]) {
      expect(detectSnesHacks(reopen(on).bytes).choices).toMatchObject({ ...more, sa1GoalieFix: true })
      expect(same(applySnesHacks(reopen(on), { sa1GoalieFix: false }), without)).toBe(0)
      // The fix's code went into room none of the others had.
      const target = /20....22(......)7a6b489829ff00a86820/.exec(hex(on.bytes, 0x100000, 0x8000))![1]
      const [low, high, bank] = target.match(/../g)!.map((b) => parseInt(b, 16))
      const at = loRomOffset(bank, low | (high << 8))
      expect(hex(on.bytes, at, 7)).toMatch(/^85..86..8a186b$/)
      expect(hex(without.bytes, at - 8, 15)).toBe('ff'.repeat(15))
    }
  })

  it('is among the recommended fixes, where it is offered', () => {
    const choices = (name: string) => {
      const state = detectSnesHacks(open(name).bytes)
      return withRecommendedSnesFixes(state.choices, state.unknown, Object.keys(state.notOffered ?? {}) as SnesHack[])
    }
    expect(choices(SA1[0]).sa1GoalieFix).toBe(true)
    for (const name of OTHERS) expect(choices(name).sa1GoalieFix).toBe(false)
  })

  it("is not offered on a build with McMarkis's own fix", () => {
    // His SA1Mul16U, with txa / clc in place, two bytes longer (the bytes after it move up in his build; here they are lost).
    const rom = open(SA1[0])
    const bytes = rom.bytes.slice()
    const at = MUL.exec(hex(bytes, 0, bytes.length))!.index / 2
    bytes.copyWithin(at + 9, at + 7, at + 60)
    bytes.set([0x8a, 0x18], at + 7)
    const own = { ...rom, bytes }
    const state = detectSnesHacks(bytes)
    expect(state.notOffered?.sa1GoalieFix).toMatch(/own fix/)
    expect(state.unknown).not.toContain('sa1GoalieFix')
    expect(() => applySnesHacks(own, { sa1GoalieFix: true })).toThrow(SnesHackError)
  })

  it.each(OTHERS)('is not offered on %s, which is not an SA-1 build', (name) => {
    const rom = open(name)
    const state = detectSnesHacks(rom.bytes)
    expect(state.notOffered?.sa1GoalieFix).toMatch(/Only for the SA-1/)
    expect(state.unknown).not.toContain('sa1GoalieFix')
    expect(() => applySnesHacks(rom, { sa1GoalieFix: true })).toThrow(SnesHackError)
  })
})
