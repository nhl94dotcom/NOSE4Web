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
    expect(target(three, CLEAR_AT)).toBe(base + 0x6a)
    // SetPlList's start and .Sa's tst.w tmpdst(a2,d0.w) / bmi.w .3 (Match Viewer: on GLHL the mark alone did not hold).
    expect(hex(before, 0x15832, 6)).toBe('387ccf144294')
    expect(hex(before, 0x12316, 8)).toBe('4a7200666b000010')
    expect(hex(three, 0x15832, 2)).toBe('4eb9')
    expect(target(three, 0x15832)).toBe(base + 0x84)
    expect(hex(three, 0x12316, 2)).toBe('4eb9')
    expect(target(three, 0x12316)).toBe(base + 0xc0)
    expect(hex(three, 0x1231c, 2)).toBe('6b0e') // bmi.s to .3 at $1232C, as the bmi.w was
    // The team's PIM total at +8 and the player's byte at +$102 (what .Sa adds to, $122EE and $12302).
    expect(hex(before, 0x122ee, 2)).toBe('d56a')
    expect(hex(before, 0x122f0, 2)).toBe('0008')
    expect(hex(before, 0x122fe, 4)).toBe('06400102')
    expect(['d5320000', '4e714e71']).toContain(hex(before, 0x12302, 4)) // nops where the PIM statistic counts checks
    expect(hex(three, base, 0xec)).toBe(
      [
        '48e7c06024486110244b610c4cdf060306780258b89c4e75',
        '7000102a00663200327cc6ce082a000600626708d2fc0364064100203' + '47cf76052321000' + '0c3200031000',
        // at the limit: bcs.s past it all (36 bytes), the mark, 10 to the team's minutes, and with the PIM add.b in, to his
        '6524d04033bc112c0066' + '0669000a0008' + '0c79d53200012302' + '660c' + 'd2fc0102e2480631000a0000' + '4e75',
        '48e7808041f8f760700f429851c8fffc4cdf01014ef9000169fa',
        // +$68 SetPlList: the loop over 32 counts from cmpi to dbf, 26 bytes
        '48e7c08041f8f760b4fcc6ce670441e80020701f' + '0c30000300006510' + '3200d2414a7210666e06' + '35bc112c1066' + '51c8ffe6',
        '4cdf0103387ccf1442944e75',
        // +$A4 .Sa
        '48e7408041f8f760b4fcc6ce670441e80020' + '3200e249' + '0c30000310006504' + '08c2000c' + '4cdf01024a7200664e75',
      ].join(''),
    )
    expect(three[base + 0xec]).not.toBe(0x48) // nothing of the code past its length
    for (const limit of [1, 5]) expect(detectHacks(on(limit, three)).choices.fightLimit).toBe(limit)
    // Off again, the same bytes as never on; with fighting out, it goes too.
    expectSameBytes(on(0, three), fights)
    expectSameBytes(hackRom(three, choices), hackRom(fights, choices))
    expectSameBytes(hackRom(before, { ...choices, fightLimit: 3 }), hackRom(before, choices))
    // With the other fighting options, the banner fix and one fight a game (which also hooks the game's start).
    // Also the options next to its new hooks: penalty time ($1230C), fight time ($1232C), any position ($1584C).
    const all = { ...choices, fighting: 'arcade' as const, fightLimit: 2, fightBannerFix: true, fightOnce: true, fightMomentum: true, lateCheckFights: true, fightInjuries: 'half' as const, penaltySeconds: 30, fightSeconds: 240, anyPosition: true, instigatorMisconduct: true, bodychecks: 'on' as const }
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
