import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, hackRom, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { expectSameBytes } from './samebytes'

// Gloves cleared at the faceoff (NHL 94 with chaos's fighting, a league's report 2026-12-09).
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const HOOK_AT = 0xfe3a

describe('gloves cleared at the faceoff, in NHL 94', () => {
  it('is off to start with, in the Fighting group after the banner fix', () => {
    expect(NO_HACKS.fightGlovesClear).toBe(false)
    expect(HACK_TITLES.fightGlovesClear).toBe('Gloves cleared at the faceoff')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks
    expect(hacks.indexOf('fightGlovesClear')).toBe(hacks.indexOf('fightBannerFix') + 1)
  })
})

describe.skipIf(roms.length === 0)('gloves cleared at the faceoff, in NHL 94 ROMs', () => {
  it.each(roms)('%s: clears glovecords at the drop, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    // Endfaceoff: bclr #sf2drec,(sflags2).w, then the bclr #gmclock that late checks hook.
    expect(hex(before, HOOK_AT, 12)).toBe('08b80002c2ee08b80000c2ea')
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    // The patch's only writes to glovecords ($FFBEE2): move.b d0,(glovecords).w and (glovecords+1).w as a fight starts.
    const text = Buffer.from(fights).toString('hex')
    expect(text.split('11c0bee2').length - 1).toBe(1)
    expect(text.split('11c0bee3').length - 1).toBe(1)
    expect(detectHacks(fights).choices.fightGlovesClear).toBe(false)

    const on = hackRom(fights, { ...choices, fighting: 'on', fightGlovesClear: true })
    expect(detectHacks(on)).toEqual({ choices: { ...detectHacks(fights).choices, fightGlovesClear: true }, unknown: [] })
    expect(hex(on, HOOK_AT, 2)).toBe('4eb9')
    // clr.w (glovecords).w, then the bclr, rts.
    expect(hex(on, target(on, HOOK_AT), 12)).toBe('4278bee208b80002c2ee4e75')
    expectSameBytes(hackRom(on, { ...choices, fighting: 'on', fightGlovesClear: false }), fights)
    expectSameBytes(hackRom(on, choices), hackRom(fights, choices))
    // Without fighting there are no gloves.
    expectSameBytes(hackRom(before, { ...choices, fightGlovesClear: true }), hackRom(before, choices))
    // With late checks, whose hook is the next instruction.
    const late = hackRom(on, { ...choices, fighting: 'on', fightGlovesClear: true, lateCheckFights: true })
    expect(detectHacks(late).choices).toMatchObject({ fightGlovesClear: true, lateCheckFights: true })
    expect([hex(late, HOOK_AT, 2), hex(late, HOOK_AT + 6, 2)]).toEqual(['4eb9', '4eb9'])
    expectSameBytes(hackRom(late, { ...choices, fighting: 'on' }), fights)
  })

  it('is unknown where the faceoff code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    const changed = hackRom(before, { ...choices, fighting: 'on' })
    changed[HOOK_AT + 3] = 0x03
    expect(detectHacks(changed).unknown).toContain('fightGlovesClear')
  })
})
