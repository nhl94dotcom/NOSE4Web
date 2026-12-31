import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fightCodeIn, fightRam, fightToolBuild } from '../src/core/fight'
import { applyHacks, detectHacks, NO_HACKS } from '../src/core/hacks'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { expectSameBytes } from './samebytes'

// A ROM built with chaos's own fight tool, as the GLHL league's is: made here from NOSE4Web's build of the patch with
// what the GLHL's has of its own (fight.ts, fightToolBuild).
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const GENESIS = path('nhl94.bin')
const put = (rom: Uint8Array, at: number, hex: string) => rom.set(Uint8Array.from(hex.match(/../g)!.map((b) => parseInt(b, 16))), at)

function toolBuild(): RomProject {
  const fighting = applyHacks(openRom(new Uint8Array(readFileSync(GENESIS))), { ...NO_HACKS, fighting: 'on' })
  const rom = buildRom(fighting)
  // The tool's fight tables: half the checks needed, fights started from a rating of 8.
  put(rom, 0x200100, '000A000F00140014')
  put(rom, 0x200110, '0008')
  // checkfight's clock test taken out: fights can start after the whistle.
  put(rom, 0x200238, '4E714E71')
  // The Fighting choice kept at $FFDF00, as chaos's build has it.
  for (const at of [0x2001e0, 0x2002c6, 0x200442, 0x2004b8, 0x200806, 0x200af2]) put(rom, at, 'DF00')
  // Its own menu: a choice text and a period length of its own.
  put(rom, 0x209450, '4F574E')
  put(rom, 0xf7abf, '07')
  return openRom(rom)
}

const FIGHT_OPTIONS = { fightMomentum: true, fightOnce: true, lateCheckFights: true, instigator: 'late' as const, fightInjuries: 'quarter' as const, fightBannerFix: true, fightLimit: 2, instigatorPims: true, injuredFightFix: true }

describe.skipIf(!existsSync(GENESIS))("chaos's own fight tool's build", () => {
  it('is known as fighting the editor leaves alone, with the menu starting at its own choice', () => {
    const tool = toolBuild()
    expect(fightToolBuild(tool.bytes)).toBe(true)
    expect(fightCodeIn(tool.bytes)).toBe(true)
    expect(fightRam(tool.bytes)).toBe(0xdf00)
    const state = detectHacks(tool.bytes)
    expect(state.unknown).toContain('fighting')
    expect(state.choices.fighting).toBe('on')
    expect([state.choices.fightMomentum, state.choices.fightOnce, state.choices.lateCheckFights, state.choices.instigator]).toEqual([false, false, false, 'every'])
  })

  it("takes the ROM bot with its Difficulty line below the tool's Fighting line, and is still known", () => {
    const tool = toolBuild()
    const before = detectHacks(tool.bytes)
    const choices = { ...before.choices, romBot: 'original' as const, romBotLine: true }
    const on = applyHacks(tool, choices)
    expect(detectHacks(on.bytes)).toEqual({ ...before, choices })
    expect(fightToolBuild(on.bytes)).toBe(true)
    expectSameBytes(buildRom(applyHacks(on, before.choices)), buildRom(applyHacks(tool, before.choices)))
  })

  it('takes the fight options, and gives them back, its own fighting untouched', () => {
    const tool = toolBuild()
    const before = buildRom(applyHacks(tool, detectHacks(tool.bytes).choices))
    const on = applyHacks(tool, { ...detectHacks(tool.bytes).choices, ...FIGHT_OPTIONS })
    const state = detectHacks(on.bytes)
    expect([state.choices.fightMomentum, state.choices.fightOnce, state.choices.lateCheckFights, state.choices.instigator, state.choices.fightInjuries, state.choices.fightBannerFix, state.choices.fightLimit, state.choices.instigatorPims, state.choices.injuredFightFix]).toEqual([
      true,
      true,
      true,
      'late',
      'quarter',
      true,
      2,
      true,
      true,
    ])
    expect(fightToolBuild(on.bytes)).toBe(true)
    // No stoppage fights with injured players: checkfight's btst #0,(gmode).w becomes a jsr, the tool's nops stay,
    // to code that, with the clock stopped, leaves checkfight for a player with pflags2 bit 2 (pf2unav).
    expect(Array.from(on.bytes.subarray(0x200232, 0x200234))).toEqual([0x4e, 0xb9])
    const code = ((on.bytes[0x200234] << 24) | (on.bytes[0x200235] << 16) | (on.bytes[0x200236] << 8) | on.bytes[0x200237]) >>> 0
    expect(Buffer.from(on.bytes.subarray(code, code + 30)).toString('hex')).toBe('08380000c2ea6710082b00020063660a082a0002006366024e75588f4e75')
    // Its tables, clock test and Fighting choice's place stay the tool's.
    expect(Array.from(on.bytes.subarray(0x200100, 0x200108))).toEqual([0, 10, 0, 15, 0, 20, 0, 20])
    expect(Array.from(on.bytes.subarray(0x200238, 0x20023c))).toEqual([0x4e, 0x71, 0x4e, 0x71])
    expect(fightRam(on.bytes)).toBe(0xdf00)
    const off = applyHacks(on, { ...state.choices, fightMomentum: false, fightOnce: false, lateCheckFights: false, instigator: 'every', fightInjuries: 'patch', fightBannerFix: false, fightLimit: 0, instigatorPims: false, injuredFightFix: false })
    expectSameBytes(buildRom(off), before)
  })

  it('takes the fight moves (no knock-back, charged punch, punch out of a grab), and gives them back', () => {
    const tool = toolBuild()
    const choices = detectHacks(tool.bytes).choices
    const before = buildRom(applyHacks(tool, choices))
    const moves = { fightNoKnockback: true, fightCharge: true, fightGrabPunch: true }
    const on = applyHacks(tool, { ...choices, ...FIGHT_OPTIONS, ...moves })
    const state = detectHacks(on.bytes)
    expect([state.choices.fightNoKnockback, state.choices.fightCharge, state.choices.fightGrabPunch]).toEqual([true, true, true])
    expect(state.unknown).toEqual(['fighting'])
    expect(fightToolBuild(on.bytes)).toBe(true)
    const off = applyHacks(on, { ...state.choices, fightNoKnockback: false, fightCharge: false, fightGrabPunch: false })
    expectSameBytes(buildRom(off), buildRom(applyHacks(tool, { ...choices, ...FIGHT_OPTIONS })))
    expectSameBytes(buildRom(applyHacks(off, choices)), before)
  })

  it('takes no stoppage fights with injured players only where its clock test is out', () => {
    const tool = toolBuild()
    const withClock = buildRom(tool)
    put(withClock, 0x200238, '6600FF04')
    const clocked = openRom(withClock)
    expect(fightToolBuild(clocked.bytes)).toBe(true)
    expect(detectHacks(clocked.bytes).choices.injuredFightFix).toBe(false)
    // There it does nothing: the patch's fights there start in play only.
    expectSameBytes(buildRom(applyHacks(clocked, { ...detectHacks(clocked.bytes).choices, injuredFightFix: true })), buildRom(applyHacks(clocked, detectHacks(clocked.bytes).choices)))
    // NOSE4Web's own build: not offered either.
    const own = applyHacks(openRom(new Uint8Array(readFileSync(GENESIS))), { ...NO_HACKS, fighting: 'on', injuredFightFix: true })
    expect(detectHacks(own.bytes).choices.injuredFightFix).toBe(false)
  })

  it('is not taken for a ROM whose fight code differs elsewhere, or for one without it', () => {
    const changed = buildRom(toolBuild())
    put(changed, 0x200300, '4E71')
    expect(fightToolBuild(changed)).toBe(false)
    expect(detectHacks(changed).choices.fighting).toBe('none')
    const plain = new Uint8Array(readFileSync(GENESIS))
    expect(fightToolBuild(plain)).toBe(false)
    expect(fightCodeIn(plain)).toBe(false)
    // NOSE4Web's own build is its own state, not the tool's.
    const own = applyHacks(openRom(plain), { ...NO_HACKS, fighting: 'arcade' }).bytes
    expect(fightToolBuild(own)).toBe(false)
    expect(fightCodeIn(own)).toBe(true)
  })
})
