import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { detectHacks, hackRom, INJURY_NAME_CODE, INJURY_NAMES } from '../src/core/hacks'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const u16 = (at: number) => (INJURY_NAME_CODE[at] << 8) | INJURY_NAME_CODE[at + 1]
const s8 = (value: number) => (value << 24) >> 24

describe('random names for injury penalties', () => {
  it('the jumps in its code land where they should, and it finds each name', () => {
    expect(INJURY_NAMES).toEqual(['Elbowing', 'Kneeing', 'Boarding'])
    const branch = (at: number) => at + 2 + s8(INJURY_NAME_CODE[at + 1])
    // Not $12: on to its own name; $12: the time, which starts with move.w PerTimeTotal,d0 after the rts.
    expect([u16(0x04) >> 8, branch(0x04)]).toEqual([0x67, 0x14])
    expect(u16(0x12)).toBe(0x4e75)
    expect(hex(INJURY_NAME_CODE, 0x14, 8)).toBe('3038c46c9078c468')
    // The choice: 0 the record's name, through Penaltylist's word $12.
    expect(hex(INJURY_NAME_CODE, 0x1c, 4)).toBe('02400003')
    expect([u16(0x20) >> 8, branch(0x20)]).toEqual([0x67, 0x2e])
    expect(hex(INJURY_NAME_CODE, 0x2e, 14)).toBe('227c00018e0cd2e9001254494e75')
    // The log: past the choice for other penalties, else bsr to it; then print.
    expect([u16(0x50) >> 8, branch(0x50)]).toEqual([0x66, 0x58])
    expect([u16(0x56) >> 8, branch(0x56)]).toEqual([0x61, 0x1c])
    expect(hex(INJURY_NAME_CODE, 0x58, 6)).toBe('4ef900011ba4')
    // lea names(pc),a1, then adda.w -2(a1,d0.w),a1 with d0 2, 4 or 6: a String each, its length word first.
    const names = 0x26 + u16(0x26)
    expect(names).toBe(0x5e)
    expect(hex(INJURY_NAME_CODE, 0x28, 4)).toBe('d2f100fe')
    const found = [1, 2, 3].map((choice) => {
      const at = names + u16(names - 2 + choice * 2)
      expect(at % 2).toBe(0)
      return Buffer.from(INJURY_NAME_CODE.subarray(at + 2, at + u16(at))).toString('latin1').replace(/\0$/, '')
    })
    expect(found).toEqual(INJURY_NAMES)
  })

  it.skipIf(roms.length === 0).each(roms)('%s: goes in and comes out', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    expect(choices.injuryNames).toBe(false)
    const plain = hackRom(before, choices)
    const on = hackRom(before, { ...choices, injuryNames: true })
    expect(detectHacks(on)).toEqual({ ...detectHacks(plain), choices: { ...detectHacks(plain).choices, injuryNames: true } })
    const base = Buffer.from(on).readUInt32BE(0x127b4)
    for (const at of [0x127b2, 0x1280a]) {
      expect(hex(before, at, 12)).toBe('227c00018e0cd2f100005449')
      expect(hex(on, at, 12)).toBe(`4eb9${base.toString(16).padStart(8, '0')}4e714e714e71`)
    }
    // The log (PenSum, $C5DE) and the clock where the game's own code has them: DisplayPenaltyEntry's movea.w #PenSum,a0
    // and GetPeriodTimeRemaining's or.w PerTimeTotal,d0 / sub.w gameclock,d0.
    expect(hex(INJURY_NAME_CODE, 0x40, 4)).toBe(hex(before, 0x932c, 4))
    expect(hex(before, 0x14a9e, 8)).toBe('8078c46c9078c468')
    expect(hex(before, 0x93ba, 10)).toBe('43eb00024ef900011ba4')
    expect(hex(on, 0x93ba, 10)).toBe(`4ef9${(base + 0x3c).toString(16).padStart(8, '0')}4e714e71`)
    expectSameBytes(on.subarray(base, base + INJURY_NAME_CODE.length), INJURY_NAME_CODE)
    expectSameBytes(hackRom(on, choices), plain)
    const changed = on.slice()
    changed[0x127bb] = 0
    expect(detectHacks(changed).unknown).toContain('injuryNames')
  })
})
