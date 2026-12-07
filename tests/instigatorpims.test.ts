import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_INSTIGATOR_CALL_AT } from '../src/core/fight'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, hackRom, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))

describe('instigator minutes to the fighter, in NHL 94', () => {
  it('is off to start with, in the Fighting group after instigator penalties', () => {
    expect(NO_HACKS.instigatorPims).toBe(false)
    expect(HACK_TITLES.instigatorPims).toBe('Instigator minutes to the fighter')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks
    expect(hacks.indexOf('instigatorPims')).toBe(hacks.indexOf('instigator') + 1)
  })
})

describe.skipIf(roms.length === 0)('instigator minutes to the fighter, in NHL 94 ROMs', () => {
  it.each(roms)('%s: names the fighter for the instigator penalty, the teammate serving it, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    // .Sa: move.b pnum(a3),d0 / move.b d0,(a4) / move.w d0,(TempPlOffset).w / ext.w d0 / addi.w #$102,d0 / add.b d2,0(a2,d0.w)
    // / subi.w #$102,d0 / asl.w #1,d0 (the add.b nops where the PIM statistic counts checks, as in CDL's).
    expect(hex(before, 0x122f2, 0x10)).toBe('102b0066188031c0c47048800640010' + '2')
    expect(['d5320000', '4e714e71']).toContain(hex(before, 0x12302, 4))
    expect(hex(before, 0x12306, 6)).toBe('04400102e340')
    // AddPenalty2's PenBuf entry: move.b SCnum+1 ($53)(a3),-(a1).
    expect(hex(before, 0x11faa, 4)).toBe('132b0053')
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    // ChkFightValue: move.w #PenInst,d0 / jsr AddPenalty2 / movea.l a4,a3 / rts.
    expect(hex(fights, FIGHT_INSTIGATOR_CALL_AT, 14)).toBe('303c002a4eb900011f62264c4e75')
    expect(detectHacks(fights).choices.instigatorPims).toBe(false)

    const on = hackRom(fights, { ...choices, fighting: 'on', instigatorPims: true })
    expect(detectHacks(on)).toEqual({ choices: { ...detectHacks(fights).choices, instigatorPims: true }, unknown: [] })
    const base = target(on, 0x122f2)
    expect(target(on, 0x12306)).toBe(base + 0x26)
    expect(hex(on, FIGHT_INSTIGATOR_CALL_AT, 2)).toBe('4eb9')
    expect(target(on, FIGHT_INSTIGATOR_CALL_AT)).toBe(base + 0x3c)
    expect(hex(on, FIGHT_INSTIGATOR_CALL_AT + 6, 8)).toBe('4e714e71264c4e75')
    expect(hex(on, base, 0x68)).toBe(
      [
        // +0: for a $2A entry, the fighter kept for the PenBuf entry's SCnum (byte 1), if any
        '102b00660c10002a66182f09327cf7a072001228000112311000670453011001225f18804e75',
        // +$26: for a $2A entry the box word's index is the teammate's (pnum(a3) x 2) again
        '04400102e3400c10002a6608' + '4240102b0066d040' + '4e75',
        // +$3C: the call
        '48e74080307cf7a07000102b00530c00000b620a122c0066520111810000' + '4cdf0102' + '303c002a4ef900011f62',
      ].join(''),
    )
    // Off again, the same bytes as never on; with fighting out, it goes too; without fighting, nothing.
    expectSameBytes(hackRom(on, { ...choices, fighting: 'on' }), fights)
    expectSameBytes(hackRom(on, choices), hackRom(fights, choices))
    expectSameBytes(hackRom(before, { ...choices, instigatorPims: true }), hackRom(before, choices))
  })

  it('is unknown where the code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    const changed = hackRom(before, choices)
    changed[0x122f3] = 0x2c
    expect(detectHacks(changed).unknown).toContain('instigatorPims')
  })
})
