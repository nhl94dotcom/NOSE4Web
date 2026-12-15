import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { applyNhl95Hacks, detectNhl95Hacks, NHL95_HACK_CHOICES, NHL95_HACK_RANGES, NHL95_HACKS, NO_NHL95_HACKS, type Nhl95Hack, type Nhl95HackChoices } from '../src/core/nhl95hacks'
import { openRom } from '../src/core/rom'

const FOLDER = resolve(process.cwd(), '..', 'NHL95')
const names = ['NHL_95.bin', 'W18.bin', 'W18p.bin'].filter((name) => existsSync(resolve(FOLDER, name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(resolve(FOLDER, name))))

// Of the options that shut each other out, one.
const LEFT_OUT: Nhl95Hack[] = ['fightingOff', 'fightingArcade', 'seasonOvertime', 'seasonShootoutNow', 'threeOnThree', 'threeOnThreeAll', 'fourOnFour']
function everything(choices: Nhl95HackChoices, unknown: Nhl95Hack[]): Partial<Nhl95HackChoices> {
  const on = (hack: Nhl95Hack): unknown => {
    if (hack === 'lineNames') return 'One|Two|3rd|P1|P2|K1|K2|Def'
    if (hack === 'baseWeight') return choices.baseWeight
    if (hack in NHL95_HACK_RANGES) return NHL95_HACK_RANGES[hack as keyof typeof NHL95_HACK_RANGES][1]
    if (hack in NHL95_HACK_CHOICES) return Object.keys(NHL95_HACK_CHOICES[hack as keyof typeof NHL95_HACK_CHOICES]).find((choice) => choice !== NO_NHL95_HACKS[hack])
    return true
  }
  return Object.fromEntries(NHL95_HACKS.filter((hack) => !LEFT_OUT.includes(hack) && !unknown.includes(hack)).map((hack) => [hack, on(hack)]))
}

describe.skipIf(names.length === 0)("every NHL '95 option at once", () => {
  it.each(names)('%s: all go in and are read back, each new one comes out alone, and all of them byte for byte', (name) => {
    const rom = open(name)
    const before = detectNhl95Hacks(rom.bytes)
    const wanted = everything(before.choices, before.unknown)
    const all = applyNhl95Hacks(rom, wanted)
    const state = detectNhl95Hacks(all.bytes)
    expect(state.unknown).toEqual(before.unknown)
    expect(state.choices).toMatchObject(wanted)
    for (const hack of ['lateCheckFights', 'nlcDefault', 'offPlaysSc1', 'shootoutSc1', 'playoffsRound2', 'intermissionReport', 'shotMap'] as const) {
      const without = applyNhl95Hacks(all, { [hack]: false })
      expect(detectNhl95Hacks(without.bytes), hack).toEqual({ ...state, choices: { ...state.choices, [hack]: false, ...(hack === 'nlcDefault' ? { lineNames: 'One|Two|3rd|P1|P2|K1|K2|NLC' } : {}) } })
    }
    const back = applyNhl95Hacks(all, before.choices)
    // The header's checksum and the room the ROM grew by aside, as it was.
    expect(detectNhl95Hacks(back.bytes)).toEqual(before)
    expect(Buffer.compare(back.bytes.slice(0x200, rom.bytes.length), rom.bytes.slice(0x200))).toBe(0)
  })
})
