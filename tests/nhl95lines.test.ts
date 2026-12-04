import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { applyNhl95Hacks, detectNhl95Hacks, nhl95HackSheet, nhl95HacksForDiscord, nhl95HackStateChanges, NHL95_HACK_SECTIONS, NO_NHL95_HACKS, Nhl95HackError, type Nhl95HackChoices } from '../src/core/nhl95hacks'
import { HACK_TITLES } from '../src/core/hacks'
import { NHL95_HACK_TITLES } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { Nhl95HacksPage } from '../src/Nhl95HacksPage'
import { expectSameBytes } from './samebytes'

// NHL 94's options for lines in NHL '95: the NLC line when no line is chosen, line changes Off playing Sc1, the line
// change box time and the line names.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { nhl95Roms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const roms = ['NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const NAMES = 'One|L 2|3rd|PP1|PP2|PK1|PK2|Def'

const [HOME, AWAY, TMLINE, TMAP, TMFLAGS, TMLINES, NLC] = [0xc288, 0xc5ee, 0x16, 0x24, 0x30, 0x16c, 0xf7f0]
const [LCFOUND, SETPERSONEL] = [0x8a2ca, 0x836cc]

// A small 68000 with what these places use. It runs from `at` to one of `to`, calls (but not those to lcfound and
// setpersonel, which are only noted) and all; a is a2 (the team), RAM is by its last 16 bits.
interface Cpu { d: number[]; a: number[]; ram: Uint8Array; calls: number[]; end: number }
function run(rom: Uint8Array, at: number, to: number[], from: Partial<Cpu>): Cpu {
  const cpu: Cpu = { d: new Array(8).fill(0), a: new Array(8).fill(0), ram: new Uint8Array(0x10000), calls: [], end: 0, ...from }
  const { d, a, ram } = cpu
  const w = (p: number) => (rom[p] << 8) | rom[p + 1]
  const s16 = (v: number) => (v << 16) >> 16
  const load = (p: number) => (p < 0x200000 ? w(p) : (ram[p & 0xffff] << 8) | ram[(p + 1) & 0xffff])
  const store = (p: number, v: number) => ram.set([(v >> 8) & 0xff, v & 0xff], p & 0xffff)
  const ea = (p: number, reg: number) => a[reg] + s16(w(p))
  const ramAt = (p: number) => 0xffff0000 + w(p)
  const stack: number[] = []
  let [pc, z] = [at, false]
  for (let steps = 0; steps < 400; steps++) {
    if (stack.length === 0 && to.includes(pc)) return { ...cpu, end: pc }
    const op = w(pc)
    const low = op & 0xff
    const test = (v: number) => void (z = (v & 0xffff) === 0)
    if (op === 0x4e71) pc += 2
    else if (op === 0x4e75) pc = stack.pop()!
    else if (op === 0x4eb9 || op === 0x4ef9 || op === 0x6100) {
      const target = op === 0x6100 ? pc + 2 + s16(w(pc + 2)) : (w(pc + 2) << 16) | w(pc + 4)
      const next = pc + (op === 0x6100 ? 4 : 6)
      if (target === LCFOUND || target === SETPERSONEL) {
        cpu.calls.push(target)
        pc = op === 0x4ef9 ? stack.pop()! : next
      } else {
        if (op !== 0x4ef9) stack.push(next)
        pc = target
      }
    } else if (op === 0x43ea) { a[1] = ea(pc + 2, 2); pc += 4 }
    else if (op === 0x43f8) { a[1] = ramAt(pc + 2); pc += 4 }
    else if (op === 0x302a) { d[0] = load(ea(pc + 2, 2)); test(d[0]); pc += 4 }
    else if (op === 0x3038 || op === 0x3238) { d[(op >> 9) & 7] = load(ramAt(pc + 2)); test(load(ramAt(pc + 2))); pc += 4 }
    else if (op === 0x3540) { store(ea(pc + 2, 2), d[0]); test(d[0]); pc += 4 }
    else if (op === 0x426a) { store(ea(pc + 2, 2), 0); z = true; pc += 4 }
    else if (op === 0x4242) { d[2] = 0; z = true; pc += 2 }
    else if (op === 0x082a || op === 0x08ea || op === 0x08aa) {
      const [bit, p] = [1 << w(pc + 2), ea(pc + 4, 2) & 0xffff]
      z = !(ram[p] & bit)
      if (op === 0x08ea) ram[p] |= bit
      if (op === 0x08aa) ram[p] &= ~bit
      pc += 6
    } else if (op === 0x0838) { z = !(ram[w(pc + 4)] & (1 << w(pc + 2))); pc += 6 }
    else if (op === 0x0c40) { test(d[0] - w(pc + 2)); pc += 4 }
    else if (op === 0xb4fc) { z = (a[2] & 0xffff) === w(pc + 2); pc += 4 }
    else if (op === 0xb078) { test(d[0] - load(ramAt(pc + 2))); pc += 4 }
    else if (op === 0xb86a) { test(d[4] - load(ea(pc + 2, 2))); pc += 4 }
    else if (op === 0xb040) { z = true; pc += 2 }
    else if (op === 0xe740) { d[0] = (d[0] << 3) & 0xffff; test(d[0]); pc += 2 }
    else if (op === 0xd2c0) { a[1] += s16(d[0]); pc += 2 }
    else if (op === 0x5049 || op === 0x5048) { a[op & 7] += 8; pc += 2 }
    else if (op === 0x22d8) { store(a[1], load(a[0])); store(a[1] + 2, load(a[0] + 2)); a[0] += 4; a[1] += 4; pc += 2 }
    else if (op === 0x303c) { d[0] = w(pc + 2); test(d[0]); pc += 4 }
    else if (op === 0x51c8) { d[0] = (d[0] - 1) & 0xffff; pc = d[0] === 0xffff ? pc + 4 : pc + 2 + s16(w(pc + 2)) }
    else if ((op & 0xf100) === 0x7000) { d[(op >> 9) & 7] = low; test(low); pc += 2 }
    else if ([0x60, 0x66, 0x67].includes(op >> 8)) {
      const taken = { 0x60: true, 0x66: !z, 0x67: z }[op >> 8]
      pc = taken ? pc + 2 + (low ? (low << 24) >> 24 : s16(w(pc + 2))) : pc + (low ? 2 : 4)
    } else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}
const long = (v: number) => 0xffff0000 + v
// A team's line, its flag and the skaters each team has out.
function teams(change: { line?: number; nlc?: boolean; men?: [number, number]; team?: number } = {}) {
  const { line = 0, nlc = false, men = [6, 6], team = HOME } = change
  const ram = new Uint8Array(0x10000)
  ram[team + TMLINE + 1] = line
  ram[team + TMFLAGS] = (nlc ? 0x20 : 0) | 0x05
  ram[HOME + TMAP + 1] = men[0]
  ram[AWAY + TMAP + 1] = men[1]
  return { ram, a: [0, 0, long(team), 0, 0, 0, 0, 0] }
}

describe("lines in NHL '95", () => {
  it("are NHL 94's options by name, off at first, with Edit Lines' other one", () => {
    const lines = ['nlcDefault', 'offPlaysSc1', 'lineBoxSeconds', 'lineNames'] as const
    expect(NHL95_HACK_SECTIONS.find((section) => section.id === 'lines')!.hacks).toEqual(['anyPosition', ...lines])
    for (const hack of lines) expect(NHL95_HACK_TITLES[hack]).toBe(HACK_TITLES[hack])
    expect(lines.map((hack) => NO_NHL95_HACKS[hack])).toEqual([false, false, 0, 'Sc1|Sc2|Chk|PP1|PP2|PK1|PK2|NLC'])
  })

  it.each(roms)('go into %s and come out, alone and together, in any order', (name) => {
    const rom = open(name)
    const base = detectNhl95Hacks(rom.bytes)
    expect(base.unknown).toEqual([])
    const all: Partial<Nhl95HackChoices> = { nlcDefault: true, offPlaysSc1: true, lineBoxSeconds: 4, lineNames: NAMES }
    for (const hack of Object.keys(all) as (keyof Nhl95HackChoices)[]) {
      // NLC's own name needs the NLC line; without it the name stays NLC.
      const alone = hack === 'lineNames' ? { lineNames: NAMES.replace('Def', 'NLC') } : { [hack]: all[hack] }
      const on = applyNhl95Hacks(rom, alone)
      expect(detectNhl95Hacks(buildRom(on))).toEqual({ choices: { ...base.choices, ...alone }, unknown: [] })
      expectSameBytes(applyNhl95Hacks(on, { [hack]: base.choices[hack] }).bytes, rom.bytes)
    }
    const on = applyNhl95Hacks(rom, all)
    expect(detectNhl95Hacks(buildRom(on))).toEqual({ choices: { ...base.choices, ...all }, unknown: [] })
    // One by one, the names first and last.
    let step = rom
    for (const change of [{ lineNames: NAMES.replace('Def', 'NLC') }, { nlcDefault: true }, { lineBoxSeconds: 4 }, { offPlaysSc1: true }, { lineNames: NAMES }]) step = applyNhl95Hacks(step, change)
    expectSameBytes(step.bytes, on.bytes)
    // Without the NLC line its name goes, and the others stay.
    const without = applyNhl95Hacks(on, { nlcDefault: false })
    expect(detectNhl95Hacks(without.bytes).choices.lineNames).toBe(NAMES.replace('Def', 'NLC'))
    expectSameBytes(applyNhl95Hacks(on, base.choices).bytes, rom.bytes)

    // With fighting and what else is about who is on the ice.
    const others: Partial<Nhl95HackChoices> = { fighting: true, fightsFour: true, fightMomentum: true, skatersFix: true, anyPosition: true, threeOnThree: true, seasonShootout: true, organResume: true, timeOnIce: true, giveaways: true }
    const both = applyNhl95Hacks(on, others)
    expect(detectNhl95Hacks(buildRom(both))).toEqual({ choices: { ...base.choices, ...all, ...others }, unknown: [] })
    expectSameBytes(applyNhl95Hacks(applyNhl95Hacks(rom, others), all).bytes, both.bytes)
    expectSameBytes(applyNhl95Hacks(both, base.choices).bytes, rom.bytes)
  })

  it.each(roms)('leave %s alone where something else has changed it', (name) => {
    const rom = open(name)
    const changed = (at: number) => {
      const bytes = rom.bytes.slice()
      bytes[at] ^= 1
      return detectNhl95Hacks(bytes).unknown
    }
    for (const at of [0x8a6c0, 0x886a1, 0x8a2f3, 0x837a1, 0x8a387, 0x8a0e7, 0x88ec7]) expect(changed(at), at.toString(16)).toContain('nlcDefault')
    expect(changed(0x8a673)).toEqual(['offPlaysSc1'])
    expect(changed(0x885fd)).toEqual(['lineBoxSeconds'])
    // The list's first length word, and one reader of three pointing somewhere else.
    expect(changed(0x8a02d)).toEqual(['nlcDefault', 'lineNames'])
    expect(changed(0x88eeb)).toEqual(['nlcDefault', 'lineNames'])
    expect(() => applyNhl95Hacks({ ...rom, bytes: rom.bytes.map((b, i) => (i === 0x8a673 ? b ^ 1 : b)) }, { offPlaysSc1: true })).toThrow(Nhl95HackError)
  })

  it.each(roms)('sets how long the box stays open in %s', (name) => {
    const rom = open(name)
    expect([hex(rom.bytes, 0x885ea, 6), hex(rom.bytes, 0x885fa, 6)]).toEqual(['357c01680042', '357c02580040'])
    for (const [lineBoxSeconds, frames] of [[1, '003c'], [4, '00f0'], [10, '0258']] as const) {
      const on = applyNhl95Hacks(rom, { lineBoxSeconds })
      expect([hex(on.bytes, 0x885ea, 6), hex(on.bytes, 0x885fa, 6)]).toEqual([`357c${frames}0042`, `357c${frames}0040`])
      expect([...on.bytes].filter((byte, i) => byte !== rom.bytes[i] && (i < 0x885ea || i >= 0x88600))).toEqual([])
    }
    expect(() => applyNhl95Hacks(rom, { lineBoxSeconds: 11 })).toThrow(Nhl95HackError)
    expect(() => applyNhl95Hacks(rom, { lineBoxSeconds: 1.5 })).toThrow(Nhl95HackError)
  })

  it.each(roms)('writes the line names in %s, three characters each', (name) => {
    const rom = open(name)
    const list = (bytes: Uint8Array, at: number, count: number) => Array.from({ length: count }, (_, k) => Buffer.from(bytes.subarray(at + k * 6, at + k * 6 + 6)).toString('latin1'))
    const entries = (names: string) => names.split('|').map((each) => `\0\x06${each.padEnd(3, ' ')}\0`)
    const names = 'A|L2|3rd|PP1|PP2|PK1|(_)|NLC'
    const plain = applyNhl95Hacks(rom, { lineNames: names }).bytes
    expect(list(plain, 0x8a02c, 7)).toEqual(entries(names).slice(0, 7))
    const nlc = applyNhl95Hacks(rom, { lineNames: NAMES, nlcDefault: true }).bytes
    const copy = Buffer.from(nlc).readUInt32BE(0x8a104)
    expect([0x88ee8, 0x88efa, 0x955e0].map((at) => Buffer.from(nlc).readUInt32BE(at))).toEqual([copy, copy, 0x8a02c])
    expect(list(nlc, copy, 8)).toEqual(entries(NAMES))
    expect(list(nlc, 0x8a02c, 7)).toEqual(entries(NAMES).slice(0, 7))
    for (const bad of ['Sc1|Sc2', NAMES.replace('One', 'Four'), NAMES.replace('One', '  '), NAMES.replace('One', 'A#'), NAMES.replace('One', '')]) {
      expect(() => applyNhl95Hacks(rom, { lineNames: bad })).toThrow('Each line name is 1 to 3 letters')
    }
  })

  it.each(roms)('copies Sc1 and not NLC with line changes Off in %s, the rest as before', (name) => {
    const rom = open(name)
    const on = applyNhl95Hacks(rom, { offPlaysSc1: true })
    expect([...on.bytes.keys()].filter((i) => on.bytes[i] !== rom.bytes[i])).toEqual([0x8a672, 0x8a673, 0x8a676, 0x8a677])
    const lines = (bytes: Uint8Array, at: number) => {
      const ram = new Uint8Array(0x10000)
      for (let i = 0; i < 64; i++) ram[0x1000 + i] = i
      const out = run(bytes, at, [0x8a682, 0x8a6cc], { ram, a: [long(0x1000), 0, long(HOME), 0, 0, 0, 0, 0] })
      return [...out.ram.subarray(HOME + TMLINES, HOME + TMLINES + 57)]
    }
    const from = (first: number[], rest: number) => [...first, ...Array.from({ length: 48 }, (_, i) => rest + i), 0]
    const eight = (start: number) => Array.from({ length: 8 }, (_, i) => start + i)
    // .copy for Off ($8A66E), .copy2 for On ($8A6BE).
    expect(lines(rom.bytes, 0x8a66e)).toEqual(from(eight(0), 16))
    expect(lines(on.bytes, 0x8a66e)).toEqual(from(eight(8), 16))
    expect(lines(rom.bytes, 0x8a6be)).toEqual(from(eight(8), 16))
    expect(lines(on.bytes, 0x8a6be)).toEqual(from(eight(8), 16))
  })

  describe.each(roms)('the NLC line when no line is chosen, in %s', (name) => {
    const rom = open(name)
    const on = applyNhl95Hacks(rom, { nlcDefault: true }).bytes

    it('keeps NLC as the lines are copied, with those copied as before', () => {
      for (const [team, at] of [[HOME, NLC], [AWAY, NLC + 8]]) {
        const ram = () => {
          const bytes = new Uint8Array(0x10000)
          for (let i = 0; i < 64; i++) bytes[0x1000 + i] = i + 1
          return bytes
        }
        const a = () => [long(0x1000), 0, long(team), 0, 0, 0, 0, 0]
        const before = run(rom.bytes, 0x8a6be, [0x8a6cc], { ram: ram(), a: a() })
        const after = run(on, 0x8a6be, [0x8a6cc], { ram: ram(), a: a() })
        expect([...after.ram.subarray(at, at + 8)]).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
        after.ram.fill(0, at, at + 8)
        expect(after).toEqual(before)
      }
    })

    it('puts it on at even strength only', () => {
      const timeOut = (change: Parameters<typeof teams>[0]) => run(on, 0x886a0, [0x886a6], teams(change))
      for (const team of [HOME, AWAY]) {
        for (const men of [[6, 6], [5, 5], [4, 4]] as [number, number][]) {
          const out = timeOut({ team, men, line: 1 })
          expect(out.calls).toEqual([LCFOUND, SETPERSONEL])
          expect([out.d[2], out.ram[team + TMLINE + 1], out.ram[team + TMFLAGS]]).toEqual([0, 0, 0x25])
        }
        for (const men of [[6, 5], [5, 6], [4, 6]] as [number, number][]) {
          const out = timeOut({ team, men, line: 1 })
          expect(out.calls).toEqual([LCFOUND])
          expect([out.d[2], out.ram[team + TMLINE + 1], out.ram[team + TMFLAGS]]).toEqual([0, 1, 0x05])
        }
      }
    })

    it('takes it off when a line is picked', () => {
      const state = teams({ nlc: true })
      const out = run(on, 0x8a2f2, [0x8a2fc], { ...state, d: [2, 0, 0, 0, 0, 0, 0, 0] })
      expect([out.calls, out.ram[HOME + TMLINE + 1], out.ram[HOME + TMFLAGS]]).toEqual([[SETPERSONEL], 2, 0x05])
    })

    it('plays it and shows it, with its own energy, while the flag counts', () => {
      for (const [team, kept] of [[HOME, NLC], [AWAY, NLC + 8]]) {
        // SetPlList's line.
        const line = (bytes: Uint8Array, change: object) => run(bytes, 0x837a0, [0x837ac], teams({ team, ...change })).a[1]
        expect(line(on, { nlc: true })).toBe(long(kept))
        expect(line(on, {})).toBe(long(team + TMLINES))
        expect(line(on, { line: 3, nlc: true })).toBe(long(team + TMLINES + 24))
        expect(line(rom.bytes, { line: 3 })).toBe(long(team + TMLINES + 24))
        // getlinee's: lines 0-6 the team's, 7 NLC.
        const energy = (number: number) => run(on, 0x8a386, [0x8a38e], { ...teams({ team }), d: [number, 0, 0, 0, 0, 0, 0, 0] }).a[1]
        expect([0, 6, 7].map(energy)).toEqual([long(team + TMLINES), long(team + TMLINES + 48), long(kept)])
        // The closed box: the row chosen (here row A), and which line it prints.
        const row = (d4: number, change: object) => {
          const out = run(on, 0x8a0e0, [0x8a0ec, 0x8a118], { ...teams({ team, ...change }), d: [1, 0, 0, 0, d4, 0, 0, 0] })
          return out.end === 0x8a118 ? 'none' : out.d[0]
        }
        expect([row(0, { nlc: true }), row(0, {}), row(0, { line: 4, nlc: true }), row(1, { nlc: true }), row(2, {})]).toEqual([7, 0, 4, 'none', 'none'])
        // The faceoff window's names, home then visitors.
        const names = (change: object) => run(on, 0x88ec6, [0x88ece], teams({ team, ...change })).d.slice(0, 2)
        const shown = (number: number) => (team === HOME ? [number, 0] : [0, number])
        expect([names({ nlc: true }), names({}), names({ line: 2, nlc: true })]).toEqual([shown(7), shown(0), shown(2)])
      }
    })
  })

  it.each(roms.slice(0, 1))('are shown on the Hacks page of %s, in the sheet and in the list of changes', (name) => {
    const rom = open(name)
    const page = (project: typeof rom) => renderToStaticMarkup(createElement(Nhl95HacksPage, { project, name: 'L', onChange: () => {} }))
    const box = (html: string, label: string) => html.match(new RegExp(`<input[^>]*aria-label="${label.replace(/[()]/g, '\\$&')}"[^>]*>`))![0]
    expect(box(page(rom), 'Line name 8 (NLC)')).toContain('disabled=""')
    expect(box(page(rom), 'Line name 1 (Sc1)')).toContain('value="Sc1"')
    expect(page(rom)).toContain('seconds for the line change box (off: 10 home, 6 visitors)')
    const on = applyNhl95Hacks(rom, { nlcDefault: true, offPlaysSc1: true, lineBoxSeconds: 4, lineNames: NAMES })
    expect(box(page(on), 'Line name 8 (NLC)')).not.toContain('disabled')
    expect(box(page(on), 'Line name 8 (NLC)')).toContain('value="Def"')
    expect(page(on)).toContain('seconds for the line change box (both teams)')
    const sheet = nhl95HackSheet(on.bytes, 'L').sections.flatMap((section) => section.items)
    expect(sheet.find((item) => item.title === 'Line names')!.text).toBe('The game names the lines One, L 2, 3rd, PP1, PP2, PK1, PK2 and Def (the NLC line) in the line change box, the faceoff window and its Edit Lines.')
    expect(sheet.find((item) => item.title === 'Line change box time')!.text).toContain('4 seconds for both teams')
    expect(nhl95HacksForDiscord(on.bytes, 'L')).toContain('- **Line change box time**: 4 seconds\n')
    expect(nhl95HackStateChanges(detectNhl95Hacks(rom.bytes), detectNhl95Hacks(on.bytes))).toEqual([
      'The NLC line when no line is chosen: off to on.',
      'Line changes Off plays Sc1: off to on.',
      "Line change box time: the original game's (10 seconds home, 6 visitors) to 4 seconds.",
      'Line names: Sc1, Sc2, Chk, PP1, PP2, PK1, PK2, NLC to One, L 2, 3rd, PP1, PP2, PK1, PK2, Def.',
    ])
  })

  // NHL '95 needs no Hold A to change lines (NHL 94's holdALines): doinput counts LineHoldTimer down from 15 while A is
  // held, then jmps to SetLCmode without the dump, whose bset #3,(sflags5).w comes after, for A let go.
  it.each(roms)('opens the box from a held A in %s without a dump', (name) => {
    const { bytes } = open(name)
    expect(hex(bytes, 0x84328, 0x38)).toBe('31bc000f4000080300066700002c537040006a000006427040004a70400066000018207cffffbf1431bc000140004cdf01004ef90008a056')
  })
})
