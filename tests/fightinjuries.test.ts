import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_INJURY_AT } from '../src/core/fight'
import { detectHacks, hackRom, type FightInjuries } from '../src/core/hacks'
import { M68k } from './m68k'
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

  // The ROM's code run from the roll to its branch, with every number the game's randomd0 ($11086) can give for the
  // range it is asked for: hurt where it goes on after the bgt.w, not where the branch (to .fall) is taken. The byte is
  // compared as signed, so the code holds the roll to 127: without that, a quarter's rolls from 128 would hurt.
  it('hurts half and a quarter as many, whatever the Checking', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    const PLAYER = 0xffb04a
    for (const [fightInjuries, times] of [['patch', 1], ['half', 2], ['quarter', 4]] as const) {
      const rom = hackRom(before, { ...choices, fighting: 'on', fightInjuries })
      let [roll, asked, hurt] = [0, 0, false]
      const cpu = new M68k(rom, {
        0x11086: (c) => {
          asked = c.d[0] & 0xffff
          c.d[0] = roll
        },
        [FIGHT_INJURY_AT + 14]: () => void (hurt = true),
        // bgt.w's distance, $34, is from the word after its opcode.
        [FIGHT_INJURY_AT + 12 + 0x34]: () => void (hurt = false),
      })
      for (const range of [60, 45]) {
        for (const checking of [0, 5, 15, 30]) {
          let count = 0
          for (roll = 0; roll < range * times; roll++) {
            cpu.a[7] = 0xfffff0
            cpu.a[0] = PLAYER
            cpu.write(PLAYER + 0x75, 1, checking)
            cpu.d[0] = range
            cpu.call(FIGHT_INJURY_AT)
            expect(asked).toBe(range * times)
            if (hurt) count++
          }
          expect([fightInjuries, range, checking, count]).toEqual([fightInjuries, range, checking, checking + 1])
        }
      }
    }
  })
})
