import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, hackRom, HACK_TITLES, NO_FLIP_CODE, NO_HACKS, noFlipsOutdated } from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks, nhl95NoFlipsOutdated, NO_FLIP_CODE95 } from '../src/core/nhl95hacks'
import { openRom } from '../src/core/rom'
import { Genesis } from './cpus'
import { expectSameBytes } from './samebytes'

// No flip passes (the user's request, 2026-12-17), NHL 94 Genesis. nhl94.bin and CDL_Season_12.bin, one level above
// the repository.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const SETPASSMODE = 0xbc06
const DOPASS_FLIP = 0xbc7e

describe('no flip passes, in NHL 94', () => {
  it('is off to start with, in Skating and the puck', () => {
    expect(NO_HACKS.noFlips).toBe(false)
    expect(HACK_TITLES.noFlips).toBe('No flip passes')
    expect(GENESIS_HACK_GROUPS.find((group) => group.id === 'skating')!.hacks).toContain('noFlips')
  })
})

describe.skipIf(roms.length === 0)('no flip passes, in NHL 94 ROMs', () => {
  it.each(roms)('%s: goes in and comes out again, with hold A for line changes too', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    expect(choices.noFlips).toBe(false)
    expect(hex(before, SETPASSMODE, 6)).toBe('31eb0054bedc')
    expect(hex(before, DOPASS_FLIP, 10)).toBe('08b80003c2f667000028')
    const on = hackRom(before, { ...choices, noFlips: true })
    expect(detectHacks(on)).toEqual({ choices: { ...choices, noFlips: true }, unknown: [] })
    const target = Buffer.from(on.buffer, on.byteOffset).readUInt32BE(SETPASSMODE + 2)
    expect(hex(on, SETPASSMODE, 2)).toBe('4eb9')
    expect(hex(on, target, NO_FLIP_CODE.length)).toBe(Buffer.from(NO_FLIP_CODE).toString('hex'))
    expect(hex(on, DOPASS_FLIP, 10)).toBe('08b80003c2f667000028') // the computer's clears as they were
    expectSameBytes(hackRom(on, choices), hackRom(before, choices), 'off again')
    // The first version, with dopass's bra.w: on, outdated, and replaced when applied again or taken out.
    const first = on.slice()
    first[0xbc84] = 0x60
    expect(detectHacks(first)).toEqual({ choices: { ...choices, noFlips: true }, unknown: [] })
    expect([first, on, before].map(noFlipsOutdated)).toEqual([true, false, false])
    expectSameBytes(hackRom(first, { ...choices, noFlips: true }), on, 'the first version replaced')
    expectSameBytes(hackRom(first, choices), hackRom(before, choices), 'the first version off')
    // dopass's bra.w without the hook is not the option.
    const half = before.slice()
    half[0xbc84] = 0x60
    expect(detectHacks(half).unknown).toEqual(['noFlips'])
    const both = { ...choices, noFlips: true, holdALines: true }
    const withHold = hackRom(before, both)
    expect(detectHacks(withHold)).toEqual({ choices: both, unknown: [] })
    expectSameBytes(hackRom(hackRom(before, { ...choices, holdALines: true }), both), withHold, 'hold A first')
    // A change to the code reads as unknown.
    const changed = on.slice()
    changed[target + 4] ^= 1
    expect(detectHacks(changed).unknown).toEqual(['noFlips'])
  })
})

// NHL '95: the same, with its own RAM ($BEFC sflags5, $BADA passdir), setpassmode at $844C0, dopass's beq at $84528.
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { nhl95Roms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const roms95 = ['NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])].filter((name) => existsSync(path(name)))
describe.skipIf(roms95.length === 0)("no flip passes, in NHL '95 ROMs", () => {
  it.each(roms95)('%s: goes in, works and comes out again', (name) => {
    const project = openRom(new Uint8Array(readFileSync(path(name))))
    const before = detectNhl95Hacks(project.bytes)
    expect(before.choices.noFlips).toBe(false)
    expect(hex(project.bytes, 0x844c0, 6)).toBe('31eb0054bada')
    expect(hex(project.bytes, 0x84522, 10)).toBe('08b80003befc67000028')
    const on = applyNhl95Hacks(project, { noFlips: true })
    const state = detectNhl95Hacks(on.bytes)
    expect(state.choices.noFlips).toBe(true)
    expect(state.unknown).toEqual(before.unknown)
    const target = Buffer.from(on.bytes.buffer, on.bytes.byteOffset).readUInt32BE(0x844c0 + 2)
    expect(hex(on.bytes, target, NO_FLIP_CODE95.length)).toBe(Buffer.from(NO_FLIP_CODE95).toString('hex'))
    expect(hex(on.bytes, 0x84528, 4)).toBe('67000028')
    const off = applyNhl95Hacks(on, { noFlips: false })
    expectSameBytes(off.bytes, applyNhl95Hacks(project, {}).bytes, 'off again')
    // The first version, with dopass's bra.w, as for NHL 94; the page's button applies the ROM's own choices.
    const first = { ...on, bytes: on.bytes.slice() }
    first.bytes[0x84528] = 0x60
    expect(detectNhl95Hacks(first.bytes)).toEqual(state)
    expect([first, on, project].map(({ bytes }) => nhl95NoFlipsOutdated(bytes))).toEqual([true, false, false])
    expectSameBytes(applyNhl95Hacks(first, state.choices).bytes, on.bytes, 'the first version replaced')
    expectSameBytes(applyNhl95Hacks(first, { noFlips: false }).bytes, off.bytes, 'the first version off')

    // setpassmode: a person's flip leaves no pass mode; B's pass and the computer's go on as before.
    const run = (person: boolean, flip: boolean) => {
      const cpu = new Genesis(on.bytes)
      cpu.a[7] = 0xfff000
      cpu.a[3] = CARRIER
      cpu.write(CARRIER + 0x54, 5, 2)
      cpu.write(CARRIER + 0x62, person ? 8 : 0, 1)
      cpu.write(0xffbefc, flip ? 8 : 0, 1)
      cpu.run(0x844c0)
      return [(cpu.read(0xffbef2, 1) & 4) !== 0, (cpu.read(0xffbefc, 1) & 8) !== 0, cpu.read(0xffbada, 2), cpu.a[7]]
    }
    expect(run(true, true)).toEqual([false, false, 0, 0xfff000])
    expect(run(true, false)).toEqual([true, false, 5, 0xfff000])
    expect(run(false, true)).toEqual([true, true, 5, 0xfff000])
  })
})

// setpassmode on tests/cpus.ts's 68000, a3 the carrier.
const SFLAGS = 0xffc2ec // bit 2 sfspdir, pass mode
const SFLAGS5 = 0xffc2f6 // bit 3 the flip
const PASSDIR = 0xffbedc
const CARRIER = 0xffb04a + 3 * 0x80
describe.skipIf(!existsSync(path('nhl94.bin')))('no flip passes in play', () => {
  const AHOLD = 0xffd41e // A's hold count, a byte a pad
  const run = (moves: { noFlips: boolean }, person: boolean, flip: boolean, pad = 0) => {
    const before = new Uint8Array(readFileSync(path('nhl94.bin')))
    const rom = hackRom(before, { ...detectHacks(before).choices, ...moves })
    const cpu = new Genesis(rom)
    cpu.a[7] = 0xfff000
    cpu.a[3] = CARRIER
    cpu.d[4] = pad
    cpu.write(CARRIER + 0x54, 5, 2) // facedir
    cpu.write(CARRIER + 0x62, person ? 8 : 0, 1)
    cpu.write(SFLAGS5, flip ? 8 : 0, 1)
    cpu.run(SETPASSMODE)
    return { passMode: (cpu.read(SFLAGS, 1) & 4) !== 0, flip: (cpu.read(SFLAGS5, 1) & 8) !== 0, passdir: cpu.read(PASSDIR, 2), sp: cpu.a[7], counts: cpu.read(AHOLD, 2) }
  }

  it("a person's flip: no pass mode, the flip cleared and that pad's A count $80; the original game goes into pass mode", () => {
    expect(run({ noFlips: true }, true, true)).toEqual({ passMode: false, flip: false, passdir: 0, sp: 0xfff000, counts: 0x8000 })
    expect(run({ noFlips: true }, true, true, 2)).toEqual({ passMode: false, flip: false, passdir: 0, sp: 0xfff000, counts: 0x0080 })
    expect(run({ noFlips: false }, true, true)).toEqual({ passMode: true, flip: true, passdir: 5, sp: 0xfff000, counts: 0 })
  })

  it("B's passes, and the computer's, go into pass mode as before", () => {
    expect(run({ noFlips: true }, true, false)).toEqual({ passMode: true, flip: false, passdir: 5, sp: 0xfff000, counts: 0 })
    expect(run({ noFlips: true }, false, true)).toEqual({ passMode: true, flip: true, passdir: 5, sp: 0xfff000, counts: 0 })
  })
})
