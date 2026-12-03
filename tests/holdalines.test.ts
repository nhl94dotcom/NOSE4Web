import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NO_HACKS } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'

const path = fileURLToPath(new URL('../../nhl94.bin', import.meta.url))
const stock = () => openRom(new Uint8Array(readFileSync(path)))

// doinput_ispc from the test of a new press of A to the skater's C button, run on a small 68000 simulator.
const [PRESS, SKATE, SET_PASS, SET_LINES] = [0xb76a, 0xb7fc, 0xbc06, 0xb8f2]
const [TIMER, OPT_LINE, SFLAGS5, SFLAGS7, PENALTY_SHOT] = [0xd41e, 0xd058, 0xc2f6, 0xc2fc, 0xc2f2]
type Ram = Map<number, number>

// One frame of A: 'press' (new), 'hold', 'release' or 'none'. What it does: skate on, dump, or the line change box.
function frame(rom: Uint8Array, ram: Ram, pad: number, a: 'press' | 'hold' | 'release' | 'none'): string {
  const d = [0, a === 'press' ? 0x40 : 0, a === 'press' || a === 'release' ? 0x40 : 0, a === 'press' || a === 'hold' ? 0x40 : 0, pad]
  const get = (at: number) => ram.get(at) ?? 0
  const w = (at: number) => (rom[at] << 8) | rom[at + 1]
  const s16 = (v: number) => (v << 16) >> 16
  let [pc, a0, z, n, called] = [PRESS, 0, false, false, '']
  for (let steps = 0; steps < 60; steps++) {
    if (pc === SKATE) return called + 'skate'
    if (pc === SET_PASS) return called + (get(SFLAGS5) & 8 ? 'dump' : 'pass')
    if (pc === SET_LINES) return called + 'lines'
    const op = w(pc)
    const set = (v: number, size = 0x80) => void ([z, n] = [v === 0, (v & size) !== 0])
    if (op === 0x0801 || op === 0x0802 || op === 0x0803) { z = !(d[op & 7] & (1 << w(pc + 2))); pc += 4 }
    else if (op === 0x0838) { z = !(get(w(pc + 4)) & (1 << w(pc + 2))); pc += 6 }
    else if (op === 0x08f8) { ram.set(w(pc + 4), get(w(pc + 4)) | (1 << w(pc + 2))); pc += 6 }
    else if (op === 0x4a44) { set(d[4], 0x8000); pc += 2 }
    else if (op === 0x4a78) { set((get(w(pc + 2)) << 8) | get(w(pc + 2) + 1), 0x8000); pc += 4 }
    else if (op === 0x4a38) { set(get(w(pc + 2))); pc += 4 }
    else if (op === 0x4a10) { set(get(a0)); pc += 2 }
    else if (op === 0x41f8) { a0 = w(pc + 2); pc += 4 }
    else if (op === 0x5248) { a0 += 1; pc += 2 }
    else if (op === 0x5310) { ram.set(a0, (get(a0) - 1) & 0xff); set(get(a0)); pc += 2 }
    else if (op === 0x5338) { const at = w(pc + 2); ram.set(at, (get(at) - 1) & 0xff); set(get(at)); pc += 4 }
    else if (op === 0x4210) { ram.set(a0, 0); set(0); pc += 2 }
    else if (op === 0x11fc) { ram.set(w(pc + 4), w(pc + 2) & 0xff); set(w(pc + 2) & 0xff); pc += 6 }
    else if (op === 0x4eb9) { expect(w(pc + 4)).toBe(SET_PASS); called = 'dump and '; pc += 6 }
    else if ([0x60, 0x66, 0x67, 0x6a].includes(op >> 8)) {
      const taken = { 0x60: true, 0x66: !z, 0x67: z, 0x6a: !n }[op >> 8]
      const short = op & 0xff
      pc = taken ? pc + 2 + (short ? (short << 24) >> 24 : s16(w(pc + 2))) : pc + (short ? 2 : 4)
    } else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}
const holding = (rom: Uint8Array, ram: Ram, pad: number, frames: number) =>
  [frame(rom, ram, pad, 'press'), ...Array.from({ length: frames - 1 }, () => frame(rom, ram, pad, 'hold'))]
const skating = (n: number) => new Array(n).fill('skate')

describe.skipIf(!existsSync(path))('hold A to change lines and keep the puck', () => {
  it('goes in at one place, is read and comes out', () => {
    const rom = stock()
    expect(detectHacks(rom.bytes).choices.holdALines).toBe(false)
    const on = applyHacks(rom, { ...NO_HACKS, holdALines: true })
    const changed = [...on.bytes.keys()].filter((i) => on.bytes[i] !== rom.bytes[i])
    expect(changed.every((i) => i >= 0xb788 && i < SKATE)).toBe(true)
    const read = openRom(buildRom(on))
    expect(detectHacks(read.bytes).choices.holdALines).toBe(true)
    expect(Buffer.compare(buildRom(applyHacks(read, NO_HACKS)), buildRom(rom))).toBe(0)
  })

  const before = existsSync(path) ? stock().bytes : new Uint8Array()
  const after = existsSync(path) ? applyHacks(stock(), { ...NO_HACKS, holdALines: true }).bytes : before

  it.each([0, 2])('a tap dumps the puck as before (d4 %i)', (pad) => {
    for (const rom of [before, after]) {
      for (const length of [1, 3, 14]) {
        const ram: Ram = new Map()
        expect(holding(rom, ram, pad, length)).toEqual(skating(length))
        expect(frame(rom, ram, pad, 'release')).toBe('dump')
      }
    }
  })

  it.each([0, 2])('held 15 frames, only the box opens, and nothing is dumped after it (d4 %i)', (pad) => {
    expect(holding(before, new Map(), pad, 15).at(-1)).toBe('dump and lines')
    const ram: Ram = new Map()
    expect(holding(after, ram, pad, 15)).toEqual([...skating(14), 'lines'])
    expect(ram.get(SFLAGS5) ?? 0).toBe(0)
    // The box takes the buttons until a line is picked (lineinput). Then A still held, or let go, or its A row's press let go.
    expect(frame(after, ram, pad, 'hold')).toBe('skate')
    expect(frame(after, ram, pad, 'release')).toBe('skate')
    expect(frame(after, ram, pad, 'none')).toBe('skate')
    // The next press is a new one.
    expect(holding(after, ram, pad, 3)).toEqual(skating(3))
    expect(frame(after, ram, pad, 'release')).toBe('dump')
  })

  it('dumps when held with line changes Off or Auto, or in a penalty shot', () => {
    for (const [at, value] of [[OPT_LINE + 1, 1], [SFLAGS7, 0x10], [PENALTY_SHOT, 4]]) {
      expect(holding(after, new Map([[at, value]]), 0, 15)).toEqual([...skating(14), 'dump'])
    }
  })

  it('keeps the two pads apart, and drops a count left from before the puck was lost', () => {
    const ram: Ram = new Map()
    holding(after, ram, 0, 5)
    expect(ram.get(TIMER)).toBe(10)
    expect(frame(after, ram, 2, 'release')).toBe('skate')
    expect(ram.get(TIMER)).toBe(10)
    expect(frame(after, ram, 0, 'none')).toBe('skate')
    expect(ram.get(TIMER)).toBe(0)
    expect(frame(after, ram, 0, 'release')).toBe('skate')
  })
})
