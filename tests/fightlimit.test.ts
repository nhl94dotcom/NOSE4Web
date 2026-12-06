import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_END_AT } from '../src/core/fight'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, hackRom, HACK_RANGES, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const CLEAR_AT = 0x77d2

describe('fight limit, in NHL 94', () => {
  it('is off to start with, 0 to 5 fights, in the Fighting group after one fight a game', () => {
    expect(NO_HACKS.fightLimit).toBe(0)
    expect(HACK_RANGES.fightLimit).toEqual([0, 5])
    expect(HACK_TITLES.fightLimit).toBe('Fight limit')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks
    expect(hacks.indexOf('fightLimit')).toBe(hacks.indexOf('fightOnce') + 1)
  })
})

describe.skipIf(roms.length === 0)('fight limit, in NHL 94 ROMs', () => {
  it.each(roms)('%s: counts each fight for both fighters, puts one at the limit out, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    // StartGame's jsr setupice, and the fight's end in .FightFall after the winner's move.w #$FFFF,$44(a0).
    expect(hex(before, CLEAR_AT, 6)).toBe('4eb9000169fa')
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    expect(hex(fights, FIGHT_END_AT - 6, 12)).toBe('317cffff004406780258b89c')
    expect(detectHacks(fights).choices.fightLimit).toBe(0)

    const on = (fightLimit: number, rom = fights) => hackRom(rom, { ...choices, fighting: 'on', fightLimit })
    const three = on(3)
    expect(detectHacks(three)).toEqual({ choices: { ...detectHacks(fights).choices, fightLimit: 3 }, unknown: [] })
    const base = target(three, FIGHT_END_AT)
    expect(hex(three, FIGHT_END_AT, 2)).toBe('4eb9')
    expect(target(three, CLEAR_AT)).toBe(base + 0x4e)
    expect(hex(three, base, 0x68)).toBe(
      [
        '48e7c06024486110244b610c4cdf060306780258b89c4e75',
        '7000102a00663200327cc6ce082a000600626708d2fc0364064100203' + '47cf76052321000' + '0c3200031000',
        '6508d04033bc112c00664e75',
        '48e7808041f8f760700f429851c8fffc4cdf01014ef9000169fa',
      ].join(''),
    )
    for (const limit of [1, 5]) expect(detectHacks(on(limit, three)).choices.fightLimit).toBe(limit)
    // Off again, the same bytes as never on; with fighting out, it goes too.
    expectSameBytes(on(0, three), fights)
    expectSameBytes(hackRom(three, choices), hackRom(fights, choices))
    expectSameBytes(hackRom(before, { ...choices, fightLimit: 3 }), hackRom(before, choices))
    // With the other fighting options, the banner fix and one fight a game (which also hooks the game's start).
    const all = { ...choices, fighting: 'arcade' as const, fightLimit: 2, fightBannerFix: true, fightOnce: true, fightMomentum: true, lateCheckFights: true, fightInjuries: 'half' as const }
    expect(detectHacks(hackRom(three, all))).toEqual({ choices: { ...detectHacks(hackRom(before, { ...choices, fighting: 'arcade' })).choices, ...all }, unknown: [] })
    expectSameBytes(hackRom(hackRom(three, all), { ...all, fightLimit: 0, fightOnce: false }), hackRom(fights, { ...all, fightLimit: 0, fightOnce: false }))
  })

  it('is unknown where the code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    const changed = hackRom(before, { ...choices, fighting: 'on' })
    changed[FIGHT_END_AT + 3] = 0x59
    expect(detectHacks(changed).unknown).toContain('fightLimit')
  })
})
