import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyNhl95Hacks, detectNhl95Hacks, NHL95_HACK_CHOICES, NHL95_HACK_RANGES, NHL95_HACKS, NO_NHL95_HACKS, Nhl95HackError, type Nhl95Hack, type Nhl95HackChoices } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { expectSameBytes } from './samebytes'

const FOLDER = resolve(process.cwd(), '..', 'NHL95')
const RETAIL = 'NHL_95.bin'
// W18 with a league's options already in: as one is taken out, the others' code may be put in other places.
const LEAGUE_SET = 'W18_league_set.bin'
// (W18p.bin, with W18.bin's code, is tried with everything on in nhl95settings.test.ts.)
const names = [RETAIL, 'W18.bin', LEAGUE_SET].filter((name) => existsSync(resolve(FOLDER, name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(resolve(FOLDER, name))))

// The options that shut each other out, and the ways of having them that are tried: each is on in one or more.
const EXCLUSIVE: Nhl95Hack[] = ['fightingOff', 'fightingArcade', 'seasonOvertime', 'seasonShootout', 'seasonShootoutNow', 'threeOnThree', 'threeOnThreeAll', 'fourOnFour', 'fourOnFourAll']
const WAYS: Nhl95Hack[][] = [
  ['seasonShootout', 'fourOnFourAll', 'fightingOff'],
  ['seasonShootoutNow', 'threeOnThreeAll', 'fightingArcade'],
  ['seasonOvertime', 'fourOnFour'],
  ['seasonOvertime', 'threeOnThree', 'fightingOff'],
]
// Every option away from the original game's: numbers at their most, and of a few choices another each way.
function everything(way: number, choices: Nhl95HackChoices): Nhl95HackChoices {
  const on = (hack: Nhl95Hack): unknown => {
    if (EXCLUSIVE.includes(hack)) return WAYS[way].includes(hack)
    if (hack === 'lineNames') return 'One|Two|3rd|P1|P2|K1|K2|Def'
    if (hack === 'baseWeight') return choices.baseWeight
    // No whistle for a held puck is code of its own.
    if (hack === 'goalieHold' && way % 2) return 0
    if (hack in NHL95_HACK_RANGES) return NHL95_HACK_RANGES[hack as keyof typeof NHL95_HACK_RANGES][1]
    if (hack in NHL95_HACK_CHOICES) {
      const others = Object.keys(NHL95_HACK_CHOICES[hack as keyof typeof NHL95_HACK_CHOICES]).filter((choice) => choice !== NO_NHL95_HACKS[hack])
      return others[way % others.length]
    }
    return true
  }
  return Object.fromEntries(NHL95_HACKS.map((hack) => [hack, on(hack)])) as unknown as Nhl95HackChoices
}

describe.skipIf(names.length === 0)("every NHL '95 option at once", () => {
  it('has every option on in one way or another', () => {
    expect([...new Set(WAYS.flat())].sort()).toEqual([...EXCLUSIVE].sort())
  })

  it.each(names.flatMap((name) => WAYS.map((way, i) => ({ name, i, with: way.join(', ') }))))('$name, with $with: all go in, are read back and come out', ({ name, i }) => {
    const rom = open(name)
    const before = detectNhl95Hacks(rom.bytes)
    expect(before.unknown).toEqual([])
    const wanted = everything(i, before.choices)
    const all = applyNhl95Hacks(rom, wanted)
    expect(detectNhl95Hacks(all.bytes)).toEqual({ choices: wanted, unknown: [] })
    expect(detectNhl95Hacks(buildRom(all))).toEqual({ choices: wanted, unknown: [] })
    const back = applyNhl95Hacks(all, before.choices)
    expect(detectNhl95Hacks(back.bytes)).toEqual(before)
    if (name !== LEAGUE_SET) expectSameBytes(back.bytes, rom.bytes)
  })

  it.skipIf(!names.includes(RETAIL))('each switch comes out alone, the rest kept', () => {
    const rom = open(RETAIL)
    const wanted = everything(0, detectNhl95Hacks(rom.bytes).choices)
    const all = applyNhl95Hacks(rom, wanted)
    const switches = NHL95_HACKS.filter((hack) => wanted[hack] === true)
    expect(switches.length).toBeGreaterThan(50)
    for (const hack of switches) {
      // Two that others need.
      if (hack === 'fighting' || hack === 'bodyBlockFix') {
        expect(() => applyNhl95Hacks(all, { [hack]: false }), hack).toThrow(Nhl95HackError)
        continue
      }
      // What goes with it: the NLC line's name, and the QR code after the game with the one in the menu.
      const along = hack === 'nlcDefault' ? { lineNames: 'One|Two|3rd|P1|P2|K1|K2|NLC' } : hack === 'boxScoreQr' ? { boxScoreQrAfter: false } : {}
      expect(detectNhl95Hacks(applyNhl95Hacks(all, { [hack]: false }).bytes), hack).toEqual({ choices: { ...wanted, [hack]: false, ...along }, unknown: [] })
    }
  })
})
