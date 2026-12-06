import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, hackRom, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const NOPWR = 0xf7ca

describe("computer's most rested line, in NHL 94", () => {
  it('is off to start with, in the lines group after Line changes Off plays Sc1', () => {
    expect(NO_HACKS.restedLines).toBe(false)
    expect(HACK_TITLES.restedLines).toBe("Computer's most rested line")
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'lines')!.hacks
    expect(hacks.indexOf('restedLines')).toBe(hacks.indexOf('offPlaysSc1') + 1)
  })
})

describe.skipIf(roms.length === 0)("computer's most rested line, in NHL 94 ROMs", () => {
  it.each(roms)('%s: takes the freshest of lines 0 to 2 at even strength, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    // CompLine: its start, .ex at $F7C4 (movem pop, rts) and .nopwr's cmpa.w #tmstruct,a2 / bne.w .away; getlinee.
    expect(hex(before, 0xf790, 10)).toBe('48e7e0807003322a0024')
    expect(hex(before, 0xf7c4, 6)).toBe('4cdf01074e75')
    expect(hex(before, NOPWR, 8)).toBe('b4fcc6ce66000072')
    expect(hex(before, 0x12eb4, 4)).toBe('48e77cf0')
    expect(choices.restedLines).toBe(false)

    const on = hackRom(before, { ...choices, restedLines: true })
    expect(detectHacks(on)).toEqual({ choices: { ...choices, restedLines: true }, unknown: [] })
    const code = target(on, NOPWR)
    expect(hex(on, NOPWR, 2)).toBe('4ef9')
    expect(hex(on, NOPWR + 6, 2)).toBe('4e71')
    expect(hex(on, code, 52)).toBe(
      '70004eb900012eb43200740070014eb900012eb4b04163043200740170024eb900012eb4b041630274023542001' + '64ef90000f7c4',
    )
    expectSameBytes(hackRom(on, choices), hackRom(before, choices))
  })

  it('is unknown where the code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    before[NOPWR + 1] = 0xfd
    expect(detectHacks(before).unknown).toContain('restedLines')
  })
})
