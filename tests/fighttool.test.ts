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

const FIGHT_OPTIONS = { fightMomentum: true, fightOnce: true, lateCheckFights: true, instigator: 'late' as const, fightInjuries: 'quarter' as const, fightBannerFix: true, fightLimit: 2, instigatorMisconduct: true }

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

  it('takes the fight options, and gives them back, its own fighting untouched', () => {
    const tool = toolBuild()
    const before = buildRom(applyHacks(tool, detectHacks(tool.bytes).choices))
    const on = applyHacks(tool, { ...detectHacks(tool.bytes).choices, ...FIGHT_OPTIONS })
    const state = detectHacks(on.bytes)
    expect([state.choices.fightMomentum, state.choices.fightOnce, state.choices.lateCheckFights, state.choices.instigator, state.choices.fightInjuries, state.choices.fightBannerFix, state.choices.fightLimit, state.choices.instigatorMisconduct]).toEqual([
      true,
      true,
      true,
      'late',
      'quarter',
      true,
      2,
      true,
    ])
    expect(fightToolBuild(on.bytes)).toBe(true)
    // Its tables, clock test and Fighting choice's place stay the tool's.
    expect(Array.from(on.bytes.subarray(0x200100, 0x200108))).toEqual([0, 10, 0, 15, 0, 20, 0, 20])
    expect(Array.from(on.bytes.subarray(0x200238, 0x20023c))).toEqual([0x4e, 0x71, 0x4e, 0x71])
    expect(fightRam(on.bytes)).toBe(0xdf00)
    const off = applyHacks(on, { ...state.choices, fightMomentum: false, fightOnce: false, lateCheckFights: false, instigator: 'every', fightInjuries: 'patch', fightBannerFix: false, fightLimit: 0, instigatorMisconduct: false })
    expectSameBytes(buildRom(off), before)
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
