import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { applyHacks, detectHacks, EVEN_UP_CODE, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k } from './m68k'

// Even-up calls (NHL 94 Genesis): checkagr's roll range, d0, after the referee's multiplier, is grown by half for a
// team with two or more calls in a row against it in the Penalty Summary, and cut to two thirds for the other team.
// The code runs here in the small 68000 interpreter, over made-up logs.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const PEN_SUM_LENGTH = 0xffc5dc
const PEN_SUM = 0xffc5de
const V = 0x80
const PLAYER = 0xffd000
const BASE = 0x80000

// log: [second, penalty (bit 7 visitors)], oldest first. Returns d0 after the call.
// pending: DelayedPen's byte (bit 1 home, bit 2 visitors have a call pending).
function range(log: [number, number][], visitor: boolean, d0: number, joypad = false, pending = 0): number {
  const rom = new Uint8Array(0x100000).fill(0xff)
  rom.set(EVEN_UP_CODE, BASE)
  const cpu = new M68k(rom)
  cpu.write(0xffc300, 1, pending)
  cpu.write(PEN_SUM_LENGTH, 2, log.length * 4)
  log.forEach(([second, penalty], i) => {
    cpu.write(PEN_SUM + 4 * i, 2, second)
    cpu.write(PEN_SUM + 4 * i + 2, 1, penalty)
    cpu.write(PEN_SUM + 4 * i + 3, 1, 5)
  })
  cpu.write(PLAYER + 0x62, 1, (visitor ? 0x40 : 0) | (joypad ? 0x08 : 0))
  cpu.a[3] = PLAYER
  cpu.a[0] = 0xa0a0a0
  cpu.d.set([d0, 0x1111, 0x2222, 0x3333, 0x4444, 0x5555, 0x6666, 0x7777])
  cpu.a[7] = 0xfffff0
  cpu.call(BASE)
  expect([cpu.a[0], cpu.a[3], cpu.a[7], ...cpu.d.slice(2)]).toEqual([0xa0a0a0, PLAYER, 0xfffff0, 0x2222, 0x3333, 0x4444, 0x5555, 0x6666, 0x7777])
  return cpu.d[0]
}

describe('Even-up calls, in NHL 94', () => {
  it('is off to start with, after referee strictness in the Rules group', () => {
    expect(NO_HACKS.evenUpCalls).toBe(false)
    expect(HACK_TITLES.evenUpCalls).toBe('Even-up calls')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'rules')!.hacks
    expect(hacks.indexOf('evenUpCalls')).toBe(hacks.indexOf('referees') + 1)
  })

  it('leaves the range alone with fewer than two calls in a row', () => {
    expect(range([], false, 130)).toBe(130)
    expect(range([[900, 0x12]], false, 130)).toBe(130)
    expect(range([[900, 0x12], [800, 0x12 | V]], false, 130)).toBe(130)
    expect(range([[900, 0x12 | V], [800, 0x12], [700, 0x12 | V]], true, 130)).toBe(130)
  })

  it('grows it by half for the team two calls in a row went against, and cuts it to two thirds for the other', () => {
    const log: [number, number][] = [[900, 0x12 | V], [800, 0x12], [700, 0x14]]
    expect(range(log, false, 130)).toBe(195)
    expect(range(log, true, 130)).toBe(86)
    expect(range(log, true, 260, true)).toBe(173)
    const visitors: [number, number][] = [[800, 0x12 | V], [700, 0x14 | V], [600, 0x16 | V]]
    expect(range(visitors, true, 65)).toBe(97)
    expect(range(visitors, false, 65)).toBe(43)
  })

  it('counts a minor and its misconduct as one call, and stops at a fight or matching minors', () => {
    expect(range([[800, 0x12], [800, 0x2a]], false, 130)).toBe(130)
    expect(range([[900, 0x12], [800, 0x12], [800, 0x2a]], false, 130)).toBe(195)
    expect(range([[900, 0x12], [800, 0x26], [800, 0x26 | V], [700, 0x12]], false, 130)).toBe(130)
    // Matching minors at 800, in either order, are not a call against one team.
    expect(range([[900, 0x12], [800, 0x12 | V], [800, 0x12], [700, 0x12]], false, 130)).toBe(130)
    expect(range([[900, 0x12], [800, 0x12], [800, 0x12 | V], [700, 0x12]], false, 130)).toBe(130)
    expect(range([[900, 0x12], [800, 0x12 | V], [800, 0x12], [700, 0x12], [600, 0x12]], false, 130)).toBe(195)
    expect(range([[900, 0x12], [700, 0x12], [700, 0x12 | V]], false, 130)).toBe(130)
  })

  it('counts a call still pending (not yet in the log) as the latest', () => {
    const HOME = 2
    const VIS = 4
    expect(range([], false, 130, false, HOME)).toBe(130)
    expect(range([[900, 0x12]], false, 130, false, HOME)).toBe(195)
    expect(range([[900, 0x12]], true, 130, false, HOME)).toBe(86)
    expect(range([[900, 0x12], [800, 0x12]], false, 130, false, VIS)).toBe(130)
    expect(range([[900, 0x12], [800, 0x12]], false, 130, false, HOME | VIS)).toBe(130)
    expect(range([[900, 0x12 | V]], true, 130, false, VIS | 1)).toBe(195)
  })

  it('reads a full log from its end', () => {
    const full: [number, number][] = Array.from({ length: 59 }, (_, i) => [1000 - i, i % 2 ? V : 0])
    expect(range(full, false, 130)).toBe(130)
    full[57] = [100, 0x12]
    full[58] = [90, 0x12]
    expect(range(full, false, 130)).toBe(195)
  })

  describe.skipIf(!existsSync(path('nhl94.bin')))('in the ROM', () => {
    const open = () => openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
    it('goes in after the referee multiplier and comes out again', () => {
      const rom = open()
      const without = detectHacks(rom.bytes)
      expect(without.choices.evenUpCalls).toBe(false)
      const on = openRom(buildRom(applyHacks(rom, { ...without.choices, evenUpCalls: true, referees: 'strict' })))
      const state = detectHacks(on.bytes)
      expect(state.choices.evenUpCalls).toBe(true)
      expect(state.choices.referees).toBe('strict')
      expect(Buffer.from(on.bytes.subarray(0x13e30, 0x13e36)).toString('hex')).toBe('c0fc00094eb9')
      const off = applyHacks(on, { ...state.choices, evenUpCalls: false, referees: 'original' })
      expect(Buffer.from(off.bytes.subarray(0x13e26, 0x13e3a))).toEqual(Buffer.from(rom.bytes.subarray(0x13e26, 0x13e3a)))
      expect(detectHacks(off.bytes).choices).toEqual(without.choices)
    })
  })
})
