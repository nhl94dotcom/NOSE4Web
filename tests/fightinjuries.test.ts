import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_INJURY_AT } from '../src/core/fight'
import { detectHacks, hackRom, type FightInjuries } from '../src/core/hacks'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const ROLL = '4eb900011086b02800756e000034'

describe.skipIf(roms.length === 0)('fight injuries, in NHL 94', () => {
  it.each(roms)('%s: the roll is made rarer or left out, and put back', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    // injtab: 60, and 45 in Arcade Mode.
    expect(hex(fights, 0x200116, 4)).toBe('003c002d')
    expect(hex(fights, FIGHT_INJURY_AT, 14)).toBe(ROLL)
    expect(detectHacks(fights).choices.fightInjuries).toBe('patch')
    const on = (fightInjuries: FightInjuries, rom = fights) => hackRom(rom, { ...choices, fighting: 'on', fightInjuries })
    const roms = { half: on('half'), quarter: on('quarter'), never: on('never') }
    for (const [choice, rom] of Object.entries(roms)) {
      expect(detectHacks(rom)).toEqual({ choices: { ...detectHacks(fights).choices, fightInjuries: choice }, unknown: [] })
      expectSameBytes(on('patch', rom), fights)
      expectSameBytes(on('half', rom), roms.half)
      // Fighting out takes it with it.
      expectSameBytes(hackRom(rom, choices), hackRom(fights, choices))
    }
    expect(hex(roms.never, FIGHT_INJURY_AT, 14)).toBe('4eb900011086b028007560000034')
    for (const [choice, shift] of [['half', 'e348'], ['quarter', 'e548']] as const) {
      const rom = roms[choice]
      const code = target(rom, FIGHT_INJURY_AT)
      expect(hex(rom, FIGHT_INJURY_AT, 14)).toBe(`4eb9${code.toString(16).padStart(8, '0')}b02800756e000034`)
      expect(hex(rom, code, 18)).toBe(`${shift}4eb9000110860c40007f6302707f4e75`)
    }
    // With the menu at Arcade and the other fighting options.
    const all = { ...choices, fighting: 'arcade' as const, fightInjuries: 'half' as const, instigator: 'lateAlways' as const, fightOnce: true, fightMomentum: true, lateCheckFights: true }
    expect(detectHacks(hackRom(roms.quarter, all))).toEqual({ choices: { ...detectHacks(hackRom(before, { ...choices, fighting: 'arcade' })).choices, ...all }, unknown: [] })
  })

  it('needs fighting, and is unknown where the code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    expectSameBytes(hackRom(before, { ...choices, fightInjuries: 'half' }), hackRom(before, choices))
    const changed = hackRom(before, { ...choices, fighting: 'on' })
    changed[FIGHT_INJURY_AT + 10] = 0x4e
    expect(detectHacks(changed).unknown).toContain('fightInjuries')
  })

  // The code's sums: a byte compared as signed, so the result is held to 127.
  it('hurts half and a quarter as many, whatever the Checking', () => {
    const hurt = (range: number, shift: number, checking: number) => Array.from({ length: range << shift }, (_, roll) => Math.min(roll, 127)).filter((roll) => roll <= checking).length / (range << shift)
    for (const range of [60, 45])
      for (let checking = 0; checking <= 30; checking++) {
        expect(hurt(range, 1, checking)).toBeCloseTo((checking + 1) / range / 2)
        expect(hurt(range, 2, checking)).toBeCloseTo((checking + 1) / range / 4)
      }
  })
})
