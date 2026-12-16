import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readU16, readU32 } from '../src/core/bytes'
import {
  applyHacks,
  detectHacks,
  FACEOFF_FADE_CODE,
  FACEOFF_FADE_HOOKS,
  MATCHUP_SYNC_CODE,
  MATCHUP_SYNC_HOOK,
  NO_HACKS,
  RECOMMENDED_FIXES,
} from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k } from './m68k'

// Two fixes for flaws found by Abdul Ahmad's NHL94Genesis project: the matchup pictures' colours (matchupColourFix)
// and the face-off fade-in (faceoffFadeFix). The code is run over the game's routines, played by the test.
const AT = 0x100000
const DOBITMAP = 0x1169a
const COPYPAL = 0x11044
const ERASER = 0x1197e
const DECOMP = 0x11738
const CHECKWINDOW = 0xafca
const PRINTX = 0xffb028
const PRINTY = 0xffb02a
const PALCOUNT = 0xffbd26
const PALFADENEW = 0xffbd28
const DISFLAGS = 0xffbf78
const SFLAGS6 = 0xffc2f8
const VPOS = 0xffbd18
const HPOS = 0xffbd1c
const PALETTE = 0x80000

type Event = { what: string; x?: number; y?: number; mask?: number; vblank?: boolean; dfng?: boolean; asIs?: boolean; regs?: number[] }

// The matchup code with dobitmap's registers for one side: x 2 the visitors, $20 home; `lines` dobitmap's d5.
// `black` colour RAM all black (the screen not yet faded in); otherwise one colour is lit.
function matchup(opts: { x: number; lines: number; changed: boolean; interrupts?: boolean; palcount?: number; asIs?: boolean; status?: number[]; black?: boolean }) {
  const rom = new Uint8Array(0x120000).fill(0xff)
  rom.set(MATCHUP_SYNC_CODE, AT)
  for (let i = 0; i < 128; i++) rom[PALETTE + i] = i
  const events: Event[] = []
  const status = [...(opts.status ?? [0x08, 0x08, 0x00, 0x00, 0x00, 0x08])]
  let last = 0
  const regs = (c: M68k) => [...c.d.slice(0, 6), ...c.a.slice(0, 3)]
  const cpu = new M68k(rom, {
    [ERASER]: (c) => {
      events.push({ what: 'erase', x: c.read(PRINTX, 2), y: c.read(PRINTY, 2), regs: [c.d[0], c.d[1], c.d[2] & 0xffff] })
      // eraser moves printy down its rows.
      c.write(PRINTY, 2, c.read(PRINTY, 2) + 6)
    },
    [DECOMP]: (c) => {
      events.push({ what: 'tiles', dfng: (c.read(DISFLAGS, 1) & 4) !== 0, regs: [c.a[2], c.d[4] & 0xffff], mask: c.mask })
      c.d[4] += 36
    },
    [DOBITMAP]: (c) => {
      events.push({ what: 'dobitmap', mask: c.mask, vblank: (last & 8) !== 0, asIs: (c.read(SFLAGS6, 1) & 1) !== 0, regs: regs(c) })
    },
    [COPYPAL]: (c) => void events.push({ what: 'colours', mask: c.mask, vblank: (last & 8) !== 0 }),
  })
  // Colour RAM: read only after a colour RAM read command from 0, a word at a time. A read gives the colour in bits
  // $0EEE only; the rest is whatever the video chip's FIFO last held (Match Viewer), played here as $1111.
  const cram = new Array<number>(64).fill(0x1111)
  if (!opts.black) cram[37] = 0x10e2
  let cramAt = -1
  cpu.io = (at, size, value) => {
    expect([at, size, value]).toEqual([0xc00004, 4, 0x20])
    cramAt = 0
  }
  cpu.ioRead = (at, size) => {
    if (at === 0xc00000) {
      expect([size, cramAt >= 0 && cramAt < 64, cpu.mask]).toEqual([2, true, 0x2700])
      return cram[cramAt++]
    }
    expect(at).toBe(0xc00004)
    last = status.length > 1 ? status.shift()! : status[0]
    return last
  }
  cpu.mask = opts.interrupts === false ? 0x2700 : 0x2000
  cpu.a[7] = 0xfffe00
  cpu.write(PRINTX, 2, opts.x)
  cpu.write(PRINTY, 2, 0xf)
  cpu.write(PALCOUNT, 2, opts.palcount ?? 0xffff)
  cpu.write(DISFLAGS, 2, 0x0100)
  cpu.write(SFLAGS6, 2, opts.asIs ? 0x0100 : 0)
  // palfadenew holds the lines as they are, or something else where the colours change.
  for (let i = 0; i < 128; i++) cpu.write(PALFADENEW + i, 1, opts.changed ? 0x55 : i)
  const before = [0, 0, 6, 6, 0x0123, opts.lines, 0xdead, 0xbeef, PALETTE, 0x90000, 0xa0000, 0x1111, 0x2222]
  before.forEach((v, i) => (i < 8 ? (cpu.d[i] = v) : (cpu.a[i - 8] = v)))
  cpu.call(AT)
  const after = [...cpu.d, ...cpu.a.slice(0, 5)]
  return { cpu, events, before, after, cramRead: cramAt }
}

describe('the matchup pictures fix', () => {
  it('blanks the box, sends the tiles, then writes the map and the colours in one vertical blank', () => {
    const { cpu, events, before, after } = matchup({ x: 2, lines: 4, changed: true })
    // The visitors' colours change: both boxes blanked (6 x 6 of the blank $7FF) at the same row.
    expect(events.map((e) => e.what)).toEqual(['erase', 'erase', 'tiles', 'dobitmap', 'colours'])
    expect(events.slice(0, 2).map((e) => [e.x, e.y, ...e.regs!])).toEqual([[2, 0xf, 6, 6, 0x7ff], [0x20, 0xf, 6, 6, 0x7ff]])
    // The tiles with dfng set (the vertical blank leaves video alone), interrupts on.
    expect(events[2]).toMatchObject({ dfng: true, mask: 0x2000, regs: [0xa0000, 0x0123] })
    // dobitmap with dobitmap's own registers, "map as is", interrupts off, in the vertical blank; then the colours.
    expect(events[3]).toMatchObject({ mask: 0x2700, vblank: true, asIs: true, regs: before.slice(0, 6).concat(before.slice(8, 11)) })
    expect(events[4]).toMatchObject({ mask: 0x2700, vblank: true })
    // Everything as it was but d4, past the tiles, as dobitmap leaves it.
    expect(after).toEqual([...before.slice(0, 4), 0x0123 + 36, ...before.slice(5)])
    expect(cpu.mask).toBe(0x2000)
    expect(cpu.a[7]).toBe(0xfffe00)
    expect([cpu.read(PRINTX, 2), cpu.read(PRINTY, 2), cpu.read(SFLAGS6, 2), cpu.read(DISFLAGS, 2)]).toEqual([2, 0xf, 0, 0x0100])
  })

  it('blanks only its own box when the colours stay or for the home side', () => {
    expect(matchup({ x: 0x20, lines: 2, changed: true }).events.filter((e) => e.what === 'erase').map((e) => e.x)).toEqual([0x20])
    expect(matchup({ x: 2, lines: 2, changed: false }).events.filter((e) => e.what === 'erase').map((e) => e.x)).toEqual([2])
    // A photo with no palette line of its own.
    expect(matchup({ x: 2, lines: 0, changed: true }).events.filter((e) => e.what === 'erase').map((e) => e.x)).toEqual([2])
  })

  it('leaves the colours to a fade that is running, and does them when a copy is waiting', () => {
    expect(matchup({ x: 2, lines: 4, changed: true, palcount: 5 }).events.map((e) => e.what)).toEqual(['erase', 'erase', 'tiles', 'dobitmap'])
    expect(matchup({ x: 2, lines: 4, changed: true, palcount: 0x64 }).events.map((e) => e.what)).toEqual(['erase', 'erase', 'tiles', 'dobitmap', 'colours'])
  })

  it("leaves the colours to the screen's own fade-in while the screen is still black", () => {
    // Match Viewer, 2026-12-15: the screen's first draw runs with interrupts on and palcount -1 (the last screen's
    // fade over); a copy then showed the screen at full brightness at once, with no fade-in.
    const first = matchup({ x: 2, lines: 4, changed: true, black: true })
    expect(first.events.map((e) => e.what)).toEqual(['erase', 'erase', 'tiles', 'dobitmap'])
    expect(first.cramRead).toBe(64)
    expect(first.after).toEqual([...first.before.slice(0, 4), 0x0123 + 36, ...first.before.slice(5)])
    // Lit: all 64 read, then the copy; a copy waiting, a fade running or interrupts off read none.
    expect(matchup({ x: 2, lines: 4, changed: true }).cramRead).toBe(64)
    expect(matchup({ x: 2, lines: 4, changed: true, palcount: 0x64 }).cramRead).toBe(-1)
    expect(matchup({ x: 2, lines: 4, changed: true, palcount: 5 }).cramRead).toBe(-1)
    expect(matchup({ x: 2, lines: 4, changed: true, interrupts: false, black: true }).cramRead).toBe(-1)
  })

  it('is dobitmap as before with interrupts off, and sends no tiles where the map is kept as is', () => {
    const off = matchup({ x: 2, lines: 4, changed: true, interrupts: false })
    expect(off.events).toEqual([{ what: 'dobitmap', mask: 0x2700, vblank: false, asIs: false, regs: off.before.slice(0, 6).concat(off.before.slice(8, 11)) }])
    expect(off.after).toEqual(off.before)
    const asIs = matchup({ x: 0x20, lines: 2, changed: false, asIs: true })
    expect(asIs.events.map((e) => e.what)).toEqual(['erase', 'dobitmap', 'colours'])
    expect(asIs.cpu.read(SFLAGS6, 2)).toBe(0x0100)
    expect(asIs.after[4]).toBe(0x0123)
  })

  it('does not hang when the video chip never leaves the vertical blank (display off)', () => {
    const { events } = matchup({ x: 2, lines: 4, changed: true, status: [0x08] })
    expect(events.map((e) => e.what)).toEqual(['erase', 'erase', 'tiles', 'dobitmap', 'colours'])
  })
})

// The fade code over a camera that moves one pixel a call towards where it settles (checkwindow, played).
function fade(start: [number, number], to: [number, number] | null) {
  const rom = new Uint8Array(0x120000).fill(0xff)
  rom.set(FACEOFF_FADE_CODE, AT)
  let calls = 0
  const cpu = new M68k(rom, {
    [CHECKWINDOW]: (c) => {
      calls++
      c.d[0] = c.d[1] = c.d[2] = c.d[3] = 0x5555
      c.a[3] = 0xffb74a
      const step = (at: number, target: number | null) => {
        const v = (c.read(at, 2) << 16) >> 16
        const goal = target ?? v + 1
        c.write(at, 2, (v + Math.sign(goal - v)) & 0xffff)
      }
      step(VPOS, to && to[0])
      step(HPOS, to && to[1])
    },
  })
  cpu.a[7] = 0xfffe00
  cpu.write(VPOS, 2, start[0] & 0xffff)
  cpu.write(HPOS, 2, start[1] & 0xffff)
  cpu.write(PALCOUNT, 2, 0x18)
  const before = [1, 2, 3, 4, 5, 6, 7, 8, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17]
  before.forEach((v, i) => (i < 8 ? (cpu.d[i] = v) : (cpu.a[i - 8] = v)))
  cpu.call(AT)
  return { calls, cpu, before, after: [...cpu.d, ...cpu.a.slice(0, 7)] }
}

describe('the face-off fade-in fix', () => {
  it('settles the camera, then holds the fade 8 vertical blanks', () => {
    const { calls, cpu, before, after } = fade([40, 0], [100, -20])
    // 60 pixels down and 20 across: 60 calls that move it, one that finds it still.
    expect(calls).toBe(61)
    expect([cpu.read(VPOS, 2), (cpu.read(HPOS, 2) << 16) >> 16]).toEqual([100, -20])
    expect(cpu.read(PALCOUNT, 2)).toBe(0x20)
    expect(after).toEqual(before)
  })

  it('runs checkwindow once on a still camera, and 64 times at most', () => {
    expect(fade([0, 0], [0, 0]).calls).toBe(1)
    const moving = fade([0, 0], null)
    expect(moving.calls).toBe(64)
    expect(moving.cpu.read(PALCOUNT, 2)).toBe(0x20)
  })
})

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const LEAGUE = ['CDL_Season_12.bin', 'RGDL_S01_FINAL.bin', 'IDL5_v02.bin', 'GDL_Season4.bin', '2on2_update.bin'].filter((name) => existsSync(path(name)))

describe.skipIf(!existsSync(path('nhl94.bin')))('the two fixes in ROMs', () => {
  it('go in and out byte for byte, alone and together, and are not among the recommended fixes', () => {
    const rom = open('nhl94.bin')
    expect(detectHacks(rom.bytes).choices).toMatchObject({ matchupColourFix: false, faceoffFadeFix: false })
    for (const wanted of [{ matchupColourFix: true }, { faceoffFadeFix: true }, { matchupColourFix: true, faceoffFadeFix: true }]) {
      const on = applyHacks(rom, { ...NO_HACKS, ...wanted })
      expect(detectHacks(on.bytes).choices).toEqual({ ...NO_HACKS, ...wanted })
      expect(Buffer.compare(buildRom(applyHacks(on, NO_HACKS)), buildRom(rom))).toBe(0)
    }
    const both = applyHacks(rom, { ...NO_HACKS, matchupColourFix: true, faceoffFadeFix: true })
    const target = readU32(both.bytes, MATCHUP_SYNC_HOOK.at + 2)
    expect(readU16(both.bytes, MATCHUP_SYNC_HOOK.at)).toBe(0x4eb9)
    expect(Buffer.from(both.bytes.subarray(target, target + MATCHUP_SYNC_CODE.length)).equals(Buffer.from(MATCHUP_SYNC_CODE))).toBe(true)
    // Both face-off hooks call the one copy of the code.
    const fades = FACEOFF_FADE_HOOKS.map((h) => readU32(both.bytes, h.at + 2))
    expect(fades[0]).toBe(fades[1])
    expect(Buffer.from(both.bytes.subarray(fades[0], fades[0] + FACEOFF_FADE_CODE.length)).equals(Buffer.from(FACEOFF_FADE_CODE))).toBe(true)
    expect([RECOMMENDED_FIXES.matchupColourFix, RECOMMENDED_FIXES.faceoffFadeFix]).toEqual([undefined, undefined])
  })

  it.skipIf(LEAGUE.length === 0)('go into league ROMs with what they have', () => {
    for (const name of LEAGUE) {
      const league = open(name)
      const before = detectHacks(league.bytes)
      expect([name, before.choices.matchupColourFix, before.choices.faceoffFadeFix]).toEqual([name, false, false])
      const wanted = { ...before.choices, matchupColourFix: true, faceoffFadeFix: true }
      const fixed = applyHacks(league, wanted)
      expect(detectHacks(fixed.bytes)).toEqual({ ...before, choices: wanted })
      // Out again: as the league ROM with its own choices put back (which writes some older hacks in NOSE4Web's form).
      expect(Buffer.compare(buildRom(applyHacks(fixed, before.choices)), buildRom(applyHacks(league, before.choices)))).toBe(0)
    }
  })
})
