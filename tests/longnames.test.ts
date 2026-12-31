import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readU16, readU32 } from '../src/core/bytes'
import {
  applyHacks,
  detectHacks,
  FACEOFF_CODE,
  HYBRID_PAINTED,
  LIMITFO_PAINTED,
  LONGNAMES_CODE,
  LONGNAMES_HOOKS,
  PAINTED_SPOTS,
  paintedCode,
} from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k } from './m68k'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const HAVE = existsSync(path('nhl94.bin'))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))

describe('Faceoffs on the painted dots', () => {
  it('changes only the dots in each piece of code', () => {
    const changed = (code: Uint8Array) => {
      const p = paintedCode(code)
      const out: string[] = []
      for (let at = 0; at < code.length; at += 2) if (readU16(code, at) !== readU16(p, at)) out.push(`${readU16(code, at).toString(16)}>${readU16(p, at).toString(16)}`)
      return out
    }
    expect(changed(FACEOFF_CODE)).toEqual(['ce>d0', 'ff32>ff30', '7046>7048', '70ba>70b8', '7241>7248', '72bf>72b8', 'ce>d0', 'ff32>ff30'])
    expect(readU16(LIMITFO_PAINTED, 0)).toBe(0xffb8)
    expect(readU16(LIMITFO_PAINTED, 18)).toBe(0x0048)
    expect(readU16(LIMITFO_PAINTED, 24)).toBe(0x0048)
  })

  it.skipIf(!HAVE)('goes in and out of nhl94.bin byte for byte, alone and with Faceoffs on the dots and Hybrid icing', () => {
    const rom = open('nhl94.bin')
    const none = detectHacks(rom.bytes).choices
    const alone = applyHacks(rom, { ...none, paintedDots: true })
    expect(detectHacks(alone.bytes).choices).toEqual({ ...none, paintedDots: true })
    // Stop4Pen's end-zone spot: 72, -72, 208, -208.
    expect(PAINTED_SPOTS.map((at) => readU16(alone.bytes, at).toString(16))).toEqual(['48', '48', 'ffb8', 'ffb8', 'd0', '48', 'ff30', '48'])
    expect(Buffer.from(alone.bytes.subarray(0x125be, 0x125be + LIMITFO_PAINTED.length))).toEqual(Buffer.from(LIMITFO_PAINTED))
    expect(Buffer.from(buildRom(applyHacks(alone, none))).equals(Buffer.from(buildRom(rom)))).toBe(true)

    const all = { ...none, paintedDots: true, faceoffFix: true, hybridIcing: true }
    for (const both of [applyHacks(alone, all), applyHacks(applyHacks(rom, { ...none, faceoffFix: true, hybridIcing: true }), all)]) {
      expect(detectHacks(both.bytes).choices).toEqual(all)
      const target = readU32(both.bytes, 0x12506)
      expect(Buffer.from(both.bytes.subarray(target, target + FACEOFF_CODE.length))).toEqual(Buffer.from(paintedCode(FACEOFF_CODE)))
      const icing = readU32(both.bytes, 0x102a2)
      expect(Buffer.from(both.bytes.subarray(icing, icing + HYBRID_PAINTED.length))).toEqual(Buffer.from(HYBRID_PAINTED))
      // The dots out again: the other two back to the game's numbers.
      const back = applyHacks(both, { ...all, paintedDots: false })
      expect(detectHacks(back.bytes).choices).toEqual({ ...all, paintedDots: false })
      expect(Buffer.from(back.bytes.subarray(readU32(back.bytes, 0x12506), readU32(back.bytes, 0x12506) + FACEOFF_CODE.length))).toEqual(Buffer.from(FACEOFF_CODE))
      expect(Buffer.from(buildRom(applyHacks(both, none))).equals(Buffer.from(buildRom(rom)))).toBe(true)
    }
  })
})

// Made-up rosters in RAM, the game's own name routines from nhl94.bin, and the fix's code at the ROM's end.
const TEAM = 0xffff8000
const TMSTRUCT = 0xffffc6ce
function names(players: [number, string][]) {
  const rom = open('nhl94.bin')
  const bytes = buildRom(applyHacks(rom, { ...detectHacks(rom.bytes).choices, longNames: true }))
  const base = readU32(bytes, LONGNAMES_HOOKS[0][0].at + 2)
  const printed: string[] = []
  const cpu = new M68k(bytes, {
    0x11ba4: (c) => {
      const at = c.a[1]
      const length = c.read(at, 2)
      let text = ''
      for (let i = 2; i < length; i++) text += String.fromCharCode(c.read(at + i, 1))
      printed.push(text.replace(/\0+$/, ''))
    },
  })
  cpu.a[7] = 0xfffe00
  // The team record: the offset to its players, then each player's name String and 8 bytes (the number first).
  cpu.write(TEAM, 2, 2)
  let at = TEAM + 2
  for (const [number, name] of players) {
    const size = 2 + name.length + (name.length & 1)
    cpu.write(at, 2, size)
    for (let i = 0; i < name.length; i++) cpu.write(at + 2 + i, 1, name.charCodeAt(i))
    if (name.length & 1) cpu.write(at + 2 + name.length, 1, 0)
    at += size
    cpu.write(at, 1, Number.parseInt(String(number), 16))
    at += 8
  }
  cpu.write(TMSTRUCT + 0x1e, 4, TEAM)
  // The penalty line: the name UpdatePA prints for player `n`.
  const penalty = (n: number) => {
    cpu.write(0xffffc470, 2, n)
    cpu.call(base)
    const a1 = cpu.a[1]
    const length = cpu.read(a1, 2)
    expect(cpu.d[0] & 0xffff).toBe(length)
    let text = ''
    for (let i = 2; i < length; i++) text += String.fromCharCode(cpu.read(a1 + i, 1))
    return text.replace(/\0+$/, '')
  }
  // The goal box's lines: the scorer (goalies are the slots under `goalies`) and an assist.
  const goal = (n: number, goalies: number, assist = false) => {
    cpu.write(0xffffbf48, 2, goalies)
    cpu.a[2] = TMSTRUCT
    cpu.d[0] = n
    cpu.call(base + (assist ? 8 : 4))
    return printed.pop()
  }
  return { penalty, goal }
}

describe.skipIf(!HAVE)('Long names fit', () => {
  it('puts the code in and out of nhl94.bin byte for byte', () => {
    const rom = open('nhl94.bin')
    const none = detectHacks(rom.bytes).choices
    const on = applyHacks(rom, { ...none, longNames: true })
    expect(detectHacks(on.bytes).choices).toEqual({ ...none, longNames: true })
    const base = readU32(on.bytes, 0x1262a)
    expect(Buffer.from(on.bytes.subarray(base, base + LONGNAMES_CODE.length))).toEqual(Buffer.from(LONGNAMES_CODE))
    expect(Buffer.from(buildRom(applyHacks(on, none))).equals(Buffer.from(buildRom(rom)))).toBe(true)
  })

  it('shortens a penalty-line name over 22 characters, leaving the rest as they were', () => {
    const g = names([
      [93, 'Ryan Nugent-Hopkins'],
      [93, 'Alexander Nugent-Hopkins'],
      [10, 'Christopher Abcdefghijklmnopqrs'],
      [10, 'Christopher Abcdefghijklmnopqrstu'],
      [8, 'Teemu Selanne'],
    ])
    expect(g.penalty(0)).toBe('93 Ryan Nugent-Hopkins')
    expect(g.penalty(1)).toBe('93 A. Nugent-Hopkins')
    expect(g.penalty(2)).toBe('10 Abcdefghijklmnopqrs')
    expect(g.penalty(3)).toBe('10 Abcdefghijklmnopqrs')
    // (The game pads a one-digit number with a space.)
    expect(g.penalty(4)).toBe(' 8 Teemu Selanne')
  })

  it('ends a goal-box name too long for its room with a full stop', () => {
    const g = names([
      [35, 'John Vanbiesbrouck'],
      [93, 'Ryan Nugent-Hopkins'],
      [28, 'Ulf Samuelsson'],
      [28, 'Ulf Samuelssonn'],
    ])
    // Slot 0 a goalie (no count after the name): 17 columns.
    expect(g.goal(0, 1)).toBe('35 Vanbiesbrouck')
    // Skaters: 13 columns, then " (N)".
    expect(g.goal(1, 1)).toBe('93 Nugent-Ho.')
    expect(g.goal(2, 1)).toBe('28 Samuelsson')
    expect(g.goal(3, 1)).toBe('28 Samuelsso.')
    expect(g.goal(1, 1, true)).toBe('93 Nugent-Ho.')
    expect(g.goal(2, 1, true)).toBe('28 Samuelsson')
  })

  it.each(['CDL_Season_12.bin', 'GDL_Season4.bin', 'NHL2008.bin', 'nhl94juiced.bin'].filter((n) => existsSync(path(n))))(
    '%s: both go in and out',
    (name) => {
      const rom = open(name)
      const none = detectHacks(rom.bytes).choices
      const wanted = { ...none, longNames: true, paintedDots: true }
      const on = applyHacks(rom, wanted)
      expect(detectHacks(on.bytes).choices).toEqual(wanted)
      const off = applyHacks(on, none)
      expect(detectHacks(off.bytes).choices).toEqual(none)
      expectSameBytes(buildRom(off), buildRom(applyHacks(rom, none)))
    },
  )
})
