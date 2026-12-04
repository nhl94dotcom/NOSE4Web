import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyNhl95Hacks, detectNhl95Hacks, nhl95HackStateChanges, NHL95_HACK_SECTIONS, NO_NHL95_HACKS, Nhl95HackError } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { nhl95Rules } from '../src/hackdraft'
import { expectSameBytes } from './samebytes'

// Instigator penalties in NHL '95, with the fighting patch: some fights as it rolls, every fight, or none. The choices by
// the clock are in nhl95latefights.test.ts.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { nhl95Roms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const roms = ['NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')

// The patch's code from tst.w (OptPen).w: beq.w out, move.w $C00008,d0, andi.w #3,d0, bne.w out, movea.w #$AC62,a0.
const CODE = (beq: string, bne: string) => `4a78cc5a${beq}303900c0000802400003${bne}307cac62`
const PATCH = CODE('67000058', '6600004a')

describe("instigator penalties in NHL '95", () => {
  it('are a fighting option, as in the patch at first, and go back to it without fighting', () => {
    expect(NO_NHL95_HACKS.instigator).toBe('patch')
    expect(NHL95_HACK_SECTIONS.find((section) => section.id === 'fighting')!.hacks.at(-1)).toBe('instigator')
    expect(nhl95Rules({ fighting: false })).toMatchObject({ instigator: 'patch' })
  })

  it.each(roms)('go in with fighting and come out of %s', (name) => {
    const rom = open(name)
    const base = detectNhl95Hacks(rom.bytes)
    expect(base.unknown).toEqual([])
    expect(base.choices.instigator).toBe('patch')
    expect(() => applyNhl95Hacks(rom, { instigator: 'always' })).toThrow(Nhl95HackError)
    expect(() => applyNhl95Hacks(rom, { fighting: true, instigator: 'every' as 'always' })).toThrow(Nhl95HackError)
    const fights = applyNhl95Hacks(rom, { fighting: true })
    expect(hex(fights.bytes, 0x1e055e, PATCH.length / 2)).toBe(PATCH)
    // Where both branches go: the routine's rts.
    expect([0x1e0564 + 0x58, 0x1e0572 + 0x4a, hex(fights.bytes, 0x1e05bc, 2)]).toEqual([0x1e05bc, 0x1e05bc, '4e75'])

    const others = { fightMomentum: true, fightOnce: true, fightsFour: true, fightingArcade: true, fightSeconds: 120 }
    const back = { fightMomentum: false, fightOnce: false, fightsFour: false, fightingArcade: false, fightSeconds: base.choices.fightSeconds }
    for (const [choice, code] of [['always', CODE('67000058', '4e714e71')], ['never', CODE('60000058', '6600004a')]] as const) {
      const on = applyNhl95Hacks(rom, { fighting: true, instigator: choice })
      expect(hex(on.bytes, 0x1e055e, code.length / 2)).toBe(code)
      // Nothing else changes.
      expect([...on.bytes].filter((byte, i) => byte !== fights.bytes[i] && (i < 0x1e0562 || i >= 0x1e0574))).toEqual([])
      expect(detectNhl95Hacks(buildRom(on))).toEqual({ choices: { ...base.choices, fighting: true, instigator: choice }, unknown: [] })
      // With the other fighting options, put in before or after it.
      const all = applyNhl95Hacks(on, others)
      expect(detectNhl95Hacks(buildRom(all))).toEqual({ choices: { ...base.choices, fighting: true, instigator: choice, ...others }, unknown: [] })
      expectSameBytes(applyNhl95Hacks(applyNhl95Hacks(fights, others), { instigator: choice }).bytes, all.bytes)
      expectSameBytes(applyNhl95Hacks(all, back).bytes, on.bytes)
      // Out again, and out with fighting.
      expectSameBytes(applyNhl95Hacks(on, { instigator: 'patch' }).bytes, fights.bytes)
      expectSameBytes(applyNhl95Hacks(all, { fighting: false, instigator: 'patch', ...back }).bytes, rom.bytes)
      expect(() => applyNhl95Hacks(on, { fighting: false })).toThrow(Nhl95HackError)
    }
    const always = applyNhl95Hacks(fights, { instigator: 'always' })
    const never = applyNhl95Hacks(always, { instigator: 'never' })
    expectSameBytes(never.bytes, applyNhl95Hacks(fights, { instigator: 'never' }).bytes)
    expect(nhl95HackStateChanges(detectNhl95Hacks(always.bytes), detectNhl95Hacks(never.bytes))).toEqual(['Instigator penalties: in every fight to never.'])
    // Both at once, which NOSE4Web never writes, plays as never.
    const odd = always.bytes.slice()
    odd[0x1e0562] = 0x60
    expect(detectNhl95Hacks(odd)).toEqual(detectNhl95Hacks(never.bytes))
  })

  it.each(roms)("go into %s with the patch as it came, which gets Match Viewer's fix too", (name) => {
    const fixed = applyNhl95Hacks(open(name), { fighting: true })
    // The period length in d1, as the patch's own file has it, where the fix uses d2.
    const bytes = fixed.bytes.slice()
    bytes[0x1e04d2] = 0x32
    for (const at of [0x1e04d7, 0x1e04e1, 0x1e04eb]) bytes[at] = 0x41
    const theirs = { ...fixed, bytes }
    expect(detectNhl95Hacks(bytes)).toEqual(detectNhl95Hacks(fixed.bytes))
    expectSameBytes(applyNhl95Hacks(theirs, { fighting: true }).bytes, fixed.bytes)
    for (const instigator of ['always', 'never'] as const) expectSameBytes(applyNhl95Hacks(theirs, { instigator }).bytes, applyNhl95Hacks(fixed, { instigator }).bytes)
  })
})
