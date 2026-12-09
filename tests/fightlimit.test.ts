import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_END_AT } from '../src/core/fight'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, fightLimitCode, fightLimitEntries, fightLimitOutdated, hackRom, HACK_RANGES, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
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
    // The fight's end as the patch has it: the count is at .Sa, which every fight's two majors go through, draws too.
    expect(hex(three, FIGHT_END_AT, 6)).toBe('06780258b89c')
    // SetPlList's start and .Sa's tst.w tmpdst(a2,d0.w) / bmi.w .3 (Match Viewer: on GLHL the mark alone did not hold).
    expect(hex(before, 0x15832, 6)).toBe('387ccf144294')
    expect(hex(before, 0x12316, 8)).toBe('4a7200666b000010')
    expect(hex(three, 0x12316, 2)).toBe('4eb9')
    const base = target(three, 0x12316)
    expect(target(three, CLEAR_AT)).toBe(base + 0x122)
    expect(hex(three, 0x15832, 2)).toBe('4eb9')
    expect(target(three, 0x15832)).toBe(base + 0x13c)
    expect(hex(three, 0x1231c, 2)).toBe('6b0e') // bmi.s to .3 at $1232C, as the bmi.w was
    // DisplayPenaltyEntry's movea.l #Penaltylist,a3 / adda.w 0(a3,d0.w),a3, after its andi.w #$7F,d0: jsr / 2 nop.
    expect(hex(before, 0x936c, 14)).toBe('0240007f267c00018e0cd6f30000')
    expect(hex(three, 0x9370, 10)).toBe(`4eb9${(base + 0x178).toString(16).padStart(8, '0')}4e714e71`)
    // InProgress's bclr #gmpen,(gmode).w: the misconduct's time (none here).
    expect(hex(three, 0x123b2, 6)).toBe(`4eb9${(base + 0x1c0).toString(16).padStart(8, '0')}`)
    // The team's PIM total at +8 and the player's byte at +$102 (what .Sa adds to, $122EE and $12302).
    expect(hex(before, 0x122ee, 2)).toBe('d56a')
    expect(hex(before, 0x122f0, 2)).toBe('0008')
    expect(hex(before, 0x122fe, 4)).toBe('06400102')
    expect(['d5320000', '4e714e71']).toContain(hex(before, 0x12302, 4)) // nops where the PIM statistic counts checks
    // The limit (+$39, +$AB and the lineup's +$153), no misconduct (+$41, +$4D) and no instigator misconducts (+$5B).
    expect([three[base + 0x39], three[base + 0xab], three[base + 0x153]]).toEqual([3, 3, 3])
    expect([three[base + 0x41], three[base + 0x4d], three[base + 0x5b]]).toEqual([0xff, 0xff, 0])
    expect(hex(three, base, 0x234)).toBe(hex(fightLimitCode(3, 0x169fa), 0, 0x234))
    expect(three[base + 0x234]).not.toBe(0x48) // nothing of the code past its length
    expect(fightLimitOutdated(three)).toBe(false)
    // The earlier versions (87a54a7: no minutes, 9ff5146: the minutes only, aacb373: draws not counted) read as on,
    // outdated, and the current one goes in at the next apply.
    for (const version of ['first', 'minutes', 'misconduct'] as const) {
      const old = three.slice()
      const entries = fightLimitEntries(version)
      old.fill(0xff, base, base + 0x234)
      old.set(fightLimitCode(3, 0x169fa, version), base)
      old.set(Buffer.from(`4eb9${(base + entries.end).toString(16).padStart(8, '0')}`, 'hex'), FIGHT_END_AT)
      old.set(Buffer.from(`4eb9${(base + entries.clear).toString(16).padStart(8, '0')}`, 'hex'), CLEAR_AT)
      old.set(Buffer.from(`4eb9${(base + entries.lineup).toString(16).padStart(8, '0')}`, 'hex'), 0x15832)
      old.set(Buffer.from(`4eb9${(base + entries.box).toString(16).padStart(8, '0')}6b0e`, 'hex'), 0x12316)
      if (version === 'misconduct') old.set(Buffer.from(`4eb9${(base + entries.display).toString(16).padStart(8, '0')}4e714e71`, 'hex'), 0x9370)
      else old.set(before.subarray(0x9370, 0x937a), 0x9370)
      old.set(before.subarray(0x123b2, 0x123b8), 0x123b2)
      expect(detectHacks(old), version).toEqual(detectHacks(three))
      expect(fightLimitOutdated(old)).toBe(true)
      expectSameBytes(hackRom(old, detectHacks(old).choices), three)
    }
    // The version before draws counted, as aacb373 had it.
    const aacb = new Uint8Array(fightLimitCode(3, 0x169fa, 'misconduct'))
    expect(aacb.length).toBe(0x156)
    expect(hex(aacb, 0, 0x156)).toBe(
      [
        '48e7c06024486110244b610c4cdf060306780258b89c4e75',
        '7000102a00663200327cc6ce082a000600626708d2fc0364064100203' + '47cf76052321000' + '0c3200031000',
        // at the limit: bcs.s past it all (98 bytes), the mark, 10 to the team's minutes,
        '6562d04033bc112c0066' + '0669000a0008',
        // the team's penalties +1, the time in d1, a2 the next PenSum entry (not past the last),
        '52690006' + '3238c466e4598278c46c9278c468' + '347cc5ded4f8c5dc0c7800ecc5dc67045878c5dc',
        // the entry: time, $14 with bit 7 for the visitors, the roster index,
        '34c114fc0014b2fcc6ce670608ea0007ffff3200e2491481',
        // and with the PIM add.b in, 10 to his byte
        '0c79d53200012302' + '660c' + 'd2fc0102e2480631000a0000' + '4e75',
        '48e7808041f8f760700f429851c8fffc4cdf01014ef9000169fa',
        // +$68 SetPlList: the loop over 32 counts from cmpi to dbf, 26 bytes
        '48e7c08041f8f760b4fcc6ce670441e80020701f' + '0c30000300006510' + '3200d2414a7210666e06' + '35bc112c1066' + '51c8ffe6',
        '4cdf0103387ccf1442944e75',
        // +$A4 .Sa
        '48e7408041f8f760b4fcc6ce670441e80020' + '3200e249' + '0c30000310006504' + '08c2000c' + '4cdf01024a7200664e75',
        // +$12A DisplayPenaltyEntry: $14 to the record after it (lea 4(pc)), else Penaltylist's; the record: slow down 1,
        // 10 minutes, "Game Misconduct" (a String: its length word, 18, then the letters and a 0)
        '0c400014670c267c00018e0cd6f300004e75' + '47fa00044e75' + '010a' + '0012' + Buffer.from('Game Misconduct\0').toString('hex'),
      ].join(''),
    )
    // The first version's at-limit part, as 87a54a7 had it; the minutes' as 9ff5146 had it.
    expect(Buffer.from(fightLimitCode(3, 0x169fa, 'first')).length).toBe(0xd0)
    expect(Buffer.from(fightLimitCode(3, 0x169fa, 'minutes')).length).toBe(0xec)
    for (const limit of [1, 5]) expect(detectHacks(on(limit, three)).choices.fightLimit).toBe(limit)
    // Off again, the same bytes as never on; with fighting out, it goes too.
    expectSameBytes(on(0, three), fights)
    expectSameBytes(hackRom(three, choices), hackRom(fights, choices))
    expectSameBytes(hackRom(before, { ...choices, fightLimit: 3 }), hackRom(before, choices))
    // With the other fighting options, the banner fix and one fight a game (which also hooks the game's start).
    // Also the options next to its new hooks: penalty time ($1230C), fight time ($1232C), any position ($1584C).
    const all = { ...choices, fighting: 'arcade' as const, fightLimit: 2, fightBannerFix: true, fightOnce: true, fightMomentum: true, lateCheckFights: true, fightInjuries: 'half' as const, penaltySeconds: 30, fightSeconds: 240, anyPosition: true, instigatorPims: true, bodychecks: 'on' as const, injuryNames: true }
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
