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

describe('instigator as a misconduct, in NHL 94', () => {
  it('is off to start with, in the Fighting group after instigator penalties', () => {
    expect(NO_HACKS.instigatorMisconduct).toBe(false)
    expect(HACK_TITLES.instigatorMisconduct).toBe('Instigator as a misconduct')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks
    expect(hacks.indexOf('instigatorMisconduct')).toBe(hacks.indexOf('instigator') + 1)
  })
})

describe.skipIf(roms.length === 0)('instigator as a misconduct, in NHL 94 ROMs', () => {
  it.each(roms)('%s: gives the instigator penalty to the fighter, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    // .Sa: move.b pnum(a3),d0 / move.b d0,(a4) / move.w d0,(TempPlOffset).w / ext.w d0 / addi.w #$102,d0 / add.b d2,0(a2,d0.w)
    // / subi.w #$102,d0 / asl.w #1,d0 (the add.b nops where the PIM statistic counts checks, as in CDL's); from .nocoin:
    // lea tmboxlist ($9A) ... bsr.w assreplace, then movem.l (sp)+,d0-d1/a1-a4 at $1237E.
    expect(hex(before, 0x122f2, 0x10)).toBe('102b0066188031c0c47048800640010' + '2')
    expect(['d5320000', '4e714e71']).toContain(hex(before, 0x12302, 4))
    expect(hex(before, 0x12306, 6)).toBe('04400102e340')
    expect(hex(before, 0x12310, 2)).toBe('003c')
    expect(hex(before, 0x12360, 4)).toBe('41ea009a')
    expect(hex(before, 0x1237a, 8)).toBe('6100e2e64cdf1e03')
    // AddPenalty2's PenBuf entry: move.b SCnum+1 ($53)(a3),-(a1).
    expect(hex(before, 0x11faa, 4)).toBe('132b0053')
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    // ChkFightValue: move.w #PenInst,d0 / jsr AddPenalty2 / movea.l a4,a3 / rts.
    expect(hex(fights, FIGHT_INSTIGATOR_CALL_AT, 14)).toBe('303c002a4eb900011f62264c4e75')
    expect(detectHacks(fights).choices.instigatorMisconduct).toBe(false)

    const on = hackRom(fights, { ...choices, fighting: 'on', instigatorMisconduct: true })
    expect(detectHacks(on)).toEqual({ choices: { ...detectHacks(fights).choices, instigatorMisconduct: true }, unknown: [] })
    const base = target(on, 0x122f2)
    expect(target(on, 0x12306)).toBe(base + 0x26)
    expect(hex(on, FIGHT_INSTIGATOR_CALL_AT, 2)).toBe('4eb9')
    expect(target(on, FIGHT_INSTIGATOR_CALL_AT)).toBe(base + 0x82)
    expect(hex(on, FIGHT_INSTIGATOR_CALL_AT + 6, 8)).toBe('4e714e71264c4e75')
    expect(hex(on, base, 0xae)).toBe(
      [
        // +0: for a $2A entry, the fighter kept for the PenBuf entry's SCnum (byte 1), if any
        '102b00660c10002a66182f09327cf7a072001228000112311000670453011001225f18804e75',
        // +$26: the time to the fighter's box word
        '04400102e3400c10002a67024e75' + '4882c4f900012310' + '4a7200666f0c' + 'd572006608f200060066' + '6026',
        '0c72fffc0066671e' + '00426000' + '35820066' + '2f0841ea009a72184a185bc9fffc1140ffff50d0205f',
        '08ab00040063588f4ef90001237e',
        // +$82: the call
        '48e74080307cf7a07000102b00530c00000b620a122c0066520111810000' + '4cdf0102' + '303c002a4ef900011f62',
      ].join(''),
    )
    // Off again, the same bytes as never on; with fighting out, it goes too; without fighting, nothing.
    expectSameBytes(hackRom(on, { ...choices, fighting: 'on' }), fights)
    expectSameBytes(hackRom(on, choices), hackRom(fights, choices))
    expectSameBytes(hackRom(before, { ...choices, instigatorMisconduct: true }), hackRom(before, choices))
  })

  it('is unknown where the code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    const changed = hackRom(before, choices)
    changed[0x122f3] = 0x2c
    expect(detectHacks(changed).unknown).toContain('instigatorMisconduct')
  })
})
