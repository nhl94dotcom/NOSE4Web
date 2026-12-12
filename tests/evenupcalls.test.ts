import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { applyHacks, detectHacks, EVEN_UP_CODE, evenUpCode, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { findCodeAll, loRomOffset } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { M68k } from './m68k'
import { Mini65816 } from './mini65816'

// Even-up calls (NHL 94 Genesis): checkagr's roll range, d0, after the referee's multiplier, is grown by half for a
// team with two or more calls in a row against it in the Penalty Summary, and cut to two thirds for the other team.
// The code runs here in the small 68000 interpreter, over made-up logs.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const PEN_SUM_LENGTH = 0xffc5dc
const V = 0x80
const PLAYER = 0xffd000
const BASE = 0x80000

// log: [second, penalty (bit 7 visitors)], oldest first. Returns d0 after the call.
// pending: DelayedPen's byte (bit 1 home, bit 2 visitors have a call pending).
// The same code with NHL '95's addresses: PenSumLength $FFC196 (PenSum after it), sflags9 $FFBF06.
const NHL95 = { code: evenUpCode(0xc196, 0xbf06), length: 0xffc196, pending: 0xffbf06 }
function range(log: [number, number][], visitor: boolean, d0: number, joypad = false, pending = 0, game = { code: EVEN_UP_CODE, length: PEN_SUM_LENGTH, pending: 0xffc300 }): number {
  const rom = new Uint8Array(0x100000).fill(0xff)
  rom.set(game.code, BASE)
  const cpu = new M68k(rom)
  cpu.write(game.pending, 1, pending)
  cpu.write(game.length, 2, log.length * 4)
  log.forEach(([second, penalty], i) => {
    cpu.write(game.length + 2 + 4 * i, 2, second)
    cpu.write(game.length + 2 + 4 * i + 2, 1, penalty)
    cpu.write(game.length + 2 + 4 * i + 3, 1, 5)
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

  it("works the same with NHL '95's addresses", () => {
    const log: [number, number][] = [[900, 0x12 | V], [800, 0x12], [700, 0x14]]
    expect(range(log, false, 130, false, 0, NHL95)).toBe(195)
    expect(range(log, true, 130, false, 0, NHL95)).toBe(86)
    expect(range([[900, 0x12]], false, 130, false, 2, NHL95)).toBe(195)
    expect(range([[900, 0x12], [800, 0x12]], false, 130, false, 6, NHL95)).toBe(130)
    expect(range([[900, 0x12], [800, 0x12]], false, 130, false, 0, NHL95)).toBe(195)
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

const NHL95_ROMS = ['NHL95/NHL_95.bin', 'NHL95/W18.bin', 'NHL95/W18p.bin'].filter((name) => existsSync(path(name)))
describe.skipIf(NHL95_ROMS.length === 0)("Even-up calls, in NHL '95", () => {
  it.each(NHL95_ROMS)('goes in after the referee multiplier and comes out again, in %s', (name) => {
    const rom = openRom(new Uint8Array(readFileSync(path(name))))
    const without = detectNhl95Hacks(rom.bytes)
    expect(without.choices.evenUpCalls).toBe(false)
    expect(without.unknown).not.toContain('evenUpCalls')
    const on = openRom(buildRom(applyNhl95Hacks(rom, { ...without.choices, evenUpCalls: true, referees: 'strict' })))
    const state = detectNhl95Hacks(on.bytes)
    expect(state.choices).toEqual({ ...without.choices, evenUpCalls: true, referees: 'strict' })
    expect(Buffer.from(on.bytes.subarray(0x8997c, 0x8997e)).toString('hex')).toBe('4eb9')
    const off = applyNhl95Hacks(on, { ...state.choices, evenUpCalls: false, referees: 'original' })
    expect(Buffer.from(off.bytes.subarray(0x89970, 0x89990))).toEqual(Buffer.from(rom.bytes.subarray(0x89970, 0x89990)))
    expect(detectNhl95Hacks(off.bytes).choices).toEqual(without.choices)
  })
})

const SNES_ROMS = ['NHL94.smc', 'NHL94_Classic.smc', 'SDL16.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc', 'nhl94_SA1_Original.sfc', 'SA1_60fps_league.smc'].filter((name) =>
  existsSync(path(name)),
)
describe.skipIf(SNES_ROMS.length === 0)('Even-up calls, on the SNES', () => {
  const opened = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
  it.each(SNES_ROMS)('goes in and comes out byte for byte, with referee strictness, in %s', (name) => {
    const rom = opened(name)
    const before = detectSnesHacks(rom.bytes)
    expect([before.choices.evenUpCalls, before.unknown.includes('evenUpCalls')]).toEqual([false, false])
    for (const referees of [undefined, 4]) {
      const on = applySnesHacks(rom, { evenUpCalls: true }, false, referees === undefined ? {} : { referees })
      const state = detectSnesHacks(on.bytes)
      expect(state.choices.evenUpCalls).toBe(true)
      expect(state.unknown).toEqual(before.unknown)
      const again = applySnesHacks(on, { evenUpCalls: true }, false, referees === undefined ? {} : { referees })
      expect(Buffer.compare(again.bytes, on.bytes)).toBe(0)
      const off = applySnesHacks(on, { evenUpCalls: false, referees: false }, false, { referees: 2 })
      expect(detectSnesHacks(off.bytes).choices.evenUpCalls).toBe(false)
      if (referees === undefined) expect(Buffer.compare(off.bytes, rom.bytes)).toBe(0)
    }
  })

  // The code, run in the small interpreter on the original game, from checkagr's jml to its own jml randomd0.
  describe.skipIf(!existsSync(path('NHL94.smc')))('rolls in the original game', () => {
    // Read when a test runs: a skipped describe's body still runs, and a clean checkout has no ROMs.
    let built: { on: Uint8Array; random: number; code: number } | undefined
    const setup = () => {
      if (built) return built
      const rom = opened('NHL94.smc')
      const agr = findCodeAll(rom.bytes, 'a9140038fd....0a0a0a0a85..bd....300206..')[0].at
      const random = rom.bytes[agr + 57] | (rom.bytes[agr + 58] << 8) | (rom.bytes[agr + 59] << 16)
      const on = applySnesHacks(rom, { evenUpCalls: true }).bytes
      const code = on[agr + 57] | (on[agr + 58] << 8) | (on[agr + 59] << 16)
      expect(loRomOffset(code >> 16, code & 0xffff)).toBeGreaterThan(0)
      return (built = { on, random, code })
    }
    // log: [second, player byte (bit 7 visitors)], oldest first; pending: PenBuf words (penalty, object << 8).
    const run = (log: [number, number][], visitor: boolean, d0: number, pending: number[] = []): number => {
      const { on, random, code } = setup()
      let rolled = -1
      const cpu = new Mini65816(on, { [random]: (c) => ((rolled = c.word(0xa5)), null) })
      cpu.set(0x163c, log.length)
      log.forEach(([second, player], i) => {
        cpu.set(0x163e + 4 * i, second)
        cpu.set(0x1640 + 4 * i, player | (0x12 << 8))
      })
      cpu.set(0x15d4, pending.length ? 8 : 0)
      pending.forEach((entry, i) => cpu.set(0x15de + 2 * i, entry))
      cpu.set(0x15de + 2 * pending.length, 0)
      const player = 0x0a
      cpu.set(0x1503 + player, visitor ? 1 : 0, 1)
      cpu.set(0xa5, d0)
      cpu.x = player
      cpu.y = 0x1234
      cpu.run(code)
      expect([cpu.x, cpu.y, cpu.stack.length]).toEqual([player, 0x1234, 0])
      return rolled
    }
    it('leans after two calls in a row against one team', () => {
      expect(run([], false, 320)).toBe(320)
      expect(run([[900, 5]], false, 320)).toBe(320)
      expect(run([[900, 5 | V], [800, 5], [700, 6]], false, 320)).toBe(480)
      expect(run([[900, 5 | V], [800, 5], [700, 6]], true, 320)).toBe(160 + 40 + 10 + 2)
      expect(run([[800, 5 | V], [700, 6 | V]], true, 160)).toBe(240)
    })
    it('counts a minor and its misconduct once and stops at matching penalties', () => {
      expect(run([[800, 5], [800, 5]], false, 320)).toBe(320)
      expect(run([[900, 5], [800, 5], [800, 5 | V], [700, 5]], false, 320)).toBe(320)
      expect(run([[900, 5], [800, 5 | V], [800, 5], [700, 5]], false, 320)).toBe(320)
    })
    it('counts a call still pending in PenBuf as the latest', () => {
      // A home player's hooking pending (object 2), a visitor's (object 8, called bit set), a pruned entry ($34).
      expect(run([[900, 5]], false, 320, [0x0220])).toBe(480)
      expect(run([[900, 5]], true, 320, [0x0034, 0x0220])).toBe(212)
      expect(run([[900, 5], [800, 5]], false, 320, [0x8820])).toBe(320)
      expect(run([[900, 5], [800, 5]], false, 320, [0x0220, 0x8820])).toBe(320)
      // Stoppages (a whistle $0A, icing $0C, offside $12) and the puck (object 14) are not calls.
      expect(run([[900, 5]], false, 320, [0x020a, 0x030c, 0x0412])).toBe(320)
      expect(run([[900, 5 | V]], false, 320, [0x0e1c])).toBe(320)
      expect(run([[900, 5]], false, 320, [0x020a, 0x0214])).toBe(480)
      // A full log ($41 entries) is not read; pending calls still are.
      const full: [number, number][] = Array.from({ length: 0x41 }, (_, i) => [2000 - 10 * i, 5])
      expect(run(full.slice(1), false, 320)).toBe(480)
      expect(run(full, false, 320)).toBe(320)
      expect(run(full, false, 320, [0x0220, 0x0322])).toBe(320)
      // Calls pending count as one, as on the Genesis (a bit for each team there).
      expect(run([], true, 320, [0x8820, 0x0922])).toBe(320)
      expect(run([[900, 5 | V]], true, 320, [0x8820, 0x0922])).toBe(480)
    })
  })
})
