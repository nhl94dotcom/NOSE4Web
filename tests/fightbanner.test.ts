import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_BANNER_AT } from '../src/core/fight'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, hackRom, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))

describe('fight banner fix, in NHL 94', () => {
  it('is off to start with, in the Fighting group after fighting', () => {
    expect(NO_HACKS.fightBannerFix).toBe(false)
    expect(HACK_TITLES.fightBannerFix).toBe('Fight banner fix')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks
    expect(hacks.indexOf('fightBannerFix')).toBe(hacks.indexOf('fighting') + 1)
  })
})

describe.skipIf(roms.length === 0)('fight banner fix, in NHL 94 ROMs', () => {
  it.each(roms)('%s: closes the referee window as a fight starts, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    // The game's own code the fix calls and reads: SetPA2 (RefStep $C3F2, then PushRef with $40), UpdatePA (RefCnt
    // $C3F0, RefPen $C3F4 against 4), PushRef ($126F8: cmp.w #$40,d0).
    expect(hex(before, 0x1268a, 14)).toBe('48e7e0c070404a78c3f26b000058')
    expect(hex(before, 0x125e8, 28)).toBe('4a78c3f06b002e769f78c3f06a00000661000090' + '0c790004ffffc3f4')
    expect(hex(before, 0x126f8, 8)).toBe('48e7e0c0b07c0040')
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    // The fighter's 90 frames before the banner (bsr.w banner at $2005A8, to $200970).
    expect(hex(fights, FIGHT_BANNER_AT, 16)).toBe('377c005a00469f6b0046640000066100')
    expect(hex(fights, 0x200970, 32)).toBe('48e7f0f8247cffffc6ce4eb90000bb36d4fc03644eb90000bb364eb900018a56')
    expect(detectHacks(fights).choices.fightBannerFix).toBe(false)

    const on = hackRom(fights, { ...choices, fighting: 'on', fightBannerFix: true })
    expect(detectHacks(on)).toEqual({ choices: { ...detectHacks(fights).choices, fightBannerFix: true }, unknown: [] })
    const code = target(on, FIGHT_BANNER_AT)
    expect(hex(on, FIGHT_BANNER_AT, 2)).toBe('4eb9')
    expect(hex(on, code, 40)).toBe('377c005a00460c780004c3f4671831fcffffc3f031fcffffc3f23f0070404eb9000126f8301f4e75')
    // Off again, the same bytes as never on; with fighting out, it goes too.
    expectSameBytes(hackRom(on, { ...choices, fighting: 'on', fightBannerFix: false }), fights)
    expectSameBytes(hackRom(on, choices), hackRom(fights, choices))
    // Without fighting there is nothing to fix.
    expectSameBytes(hackRom(before, { ...choices, fightBannerFix: true }), hackRom(before, choices))
    // With the other fighting options.
    const all = { ...choices, fighting: 'arcade' as const, fightBannerFix: true, fightInjuries: 'half' as const, instigator: 'lateAlways' as const, fightOnce: true, fightMomentum: true, lateCheckFights: true }
    expect(detectHacks(hackRom(on, all))).toEqual({ choices: { ...detectHacks(hackRom(before, { ...choices, fighting: 'arcade' })).choices, ...all }, unknown: [] })
  })

  it('is unknown where the code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    const changed = hackRom(before, { ...choices, fighting: 'on' })
    changed[FIGHT_BANNER_AT + 3] = 0x5b
    expect(detectHacks(changed).unknown).toContain('fightBannerFix')
  })
})
