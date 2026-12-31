import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, NO_HACKS } from '../src/core/hacks'
import { applyNhl95Hacks } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { applySnesHacks } from '../src/core/sneshacks'

// Fights 4 on 4: the number of skaters while penalties run out, with up to five in the box. Each game's own
// updatepentime (the second by second part, for one team) runs on a small simulator, with the option's code; releasepl,
// SetPlList and the sounds are answered here.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const has = (name: string) => existsSync(path(name))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const find = (rom: Uint8Array, pattern: string, from = 0) => {
  const at = Buffer.from(rom).indexOf(Buffer.from(pattern, 'hex'), from)
  expect(at, pattern).toBeGreaterThan(0)
  return at
}

type InBox = [player: number, word: number][]
interface Team {
  words: number[]
  list: number[]
  tmap: number
  released: number[]
}
type Tick = (team: Team) => void
// A bench player, whom SetPlList wants for one skater more.
const SUB = 9

// ---------------------------------------------------------------- the 68000
interface GenesisPlaces {
  list: number
  words: number
  release: number
  setPlList?: number
  sfx: number
}
// To the routine's rts, the team in a2; or, for the goal, to `stop`, the team in a1 and the scorers in a2.
// `other`: for the clock, the team in a3; d0 is kept in `result`.
function genesisTick(rom: Uint8Array, start: number, at: GenesisPlaces, stop = 0, other?: Team, result: number[] = []): Tick {
  const scorers = 0xd000
  const ram = new Uint8Array(0x10000)
  const base = 0xc6ce
  const r16 = (a: number) => (rom[a] << 8) | rom[a + 1]
  const sign = (v: number, size: number) => (size === 1 ? (v << 24) >> 24 : size === 2 ? (v << 16) >> 16 : v | 0)
  const load = (a: number, size: number) => {
    let v = 0
    for (let i = 0; i < size; i++) v = v * 256 + ram[(a + i) & 0xffff]
    return v
  }
  const store = (a: number, size: number, v: number) => {
    for (let i = 0; i < size; i++) ram[(a + i) & 0xffff] = Math.floor((v >>> 0) / 256 ** (size - 1 - i)) & 0xff
  }
  return (team) => {
    ram.fill(0)
    team.words.forEach((w, i) => store(base + at.words + i * 2, 2, w))
    ;[...team.list.map((p) => p * 2), 0xff].forEach((b, i) => store(base + at.list + i, 1, b))
    store(base + 0x24, 2, team.tmap)
    const d = [0, 0, 0, 0, 0, 0, 0, 0]
    const a = [0, stop ? base : 0, stop ? scorers : base, scorers, 0, 0, 0, 0xf000]
    if (other) {
      other.words.forEach((w, i) => store(scorers + at.words + i * 2, 2, w))
      ;[...other.list.map((p) => p * 2), 0xff].forEach((b, i) => store(scorers + at.list + i, 1, b))
      store(scorers + 0x24, 2, other.tmap)
    }
    let [pc, z, n, v, c] = [start, false, false, false, false]
    const push = (value: number, size = 4) => store((a[7] -= size), size, value)
    const pop = (size = 4) => load((a[7] += size) - size, size)
    const next = () => r16((pc += 2) - 2)
    if (!stop) push(0)
    const test = (value: number, size: number) => void ([z, n, v, c] = [sign(value, size) === 0, sign(value, size) < 0, false, false])
    const compare = (to: number, from: number, size: number) => {
      const [x, y] = [sign(to, size), sign(from, size)]
      const mask = 2 ** (size * 8)
      test(to - from, size)
      v = x - y !== sign(x - y, size)
      c = (to >>> 0) % mask < (from >>> 0) % mask
    }
    const indexed = (from: number) => {
      const ext = next()
      return from + sign(d[(ext >> 12) & 7], 2) + sign(ext & 0xff, 1)
    }
    // An operand: read it, write it.
    const ea = (mode: number, reg: number, size: number): { address?: number; get: () => number; set: (value: number) => void } => {
      const mem = (address: number) => ({ address, get: () => load(address, size), set: (value: number) => store(address, size, value) })
      const mask = 2 ** (size * 8)
      if (mode === 0) return { get: () => (d[reg] >>> 0) % mask, set: (value) => void (d[reg] = (d[reg] >>> 0) - ((d[reg] >>> 0) % mask) + (((value % mask) + mask) % mask)) }
      if (mode === 1) return { get: () => a[reg], set: (value) => void (a[reg] = sign(value, size)) }
      if (mode === 2) return mem(a[reg])
      if (mode === 3) return mem((a[reg] += size) - size)
      if (mode === 4) return mem((a[reg] -= size))
      if (mode === 5) return mem(a[reg] + sign(next(), 2))
      if (mode === 6) return mem(indexed(a[reg]))
      if (reg === 0) return mem(next())
      if (reg === 4) { const value = next(); return { get: () => value, set: () => undefined } }
      throw new Error(`operand ${mode} ${reg} at ${pc.toString(16)}`)
    }
    const call = (to: number) => {
      if (to === at.release) {
        team.released.push(d[0] / 2)
        store(base + at.words + d[0], 2, 0xffff)
        store(base + 0x24, 2, load(base + 0x24, 2) + 1)
      } else if (to === at.setPlList) {
        store(0xcf14, 6, 0)
        ;[1, 3, 4, 6, SUB + 1, 0].forEach((b, i) => store(0xcf14 + i, 1, b))
        ;[0, 1, 2, 4, 3, 0].forEach((b, i) => store(0xcf14 + 6 + i, 1, b))
        d.fill(0x1234, 0, 5)
      } else if (to === at.sfx) a[7] += 2
      else {
        push(pc)
        pc = to
      }
    }
    for (let steps = 0; pc !== stop; steps++) {
      if (steps > 20000) throw new Error('ran too long')
      const here = pc
      const op = next()
      const [mode, reg, high, size] = [(op >> 3) & 7, op & 7, (op >> 9) & 7, [1, 2, 4, 0][(op >> 6) & 3]]
      const line = op >> 12
      if (op === 0x4e71) continue
      else if (op === 0xc34a) [a[1], a[2]] = [a[2], a[1]]
      else if (op === 0x4e75) pc = pop()
      else if (op === 0x4eb9) call(next() * 65536 + next())
      else if (op === 0x023c) { const keep = next(); if (!(keep & 4)) z = false }
      else if (op === 0x003c) { if (next() & 4) z = true }
      else if (op >> 8 === 0x08 && high === 4 && size === 1) {
        const bit = next() & (mode === 0 ? 31 : 7)
        z = ((ea(mode, reg, mode === 0 ? 4 : 1).get() >>> bit) & 1) === 0
      } else if (op >> 8 === 0x02) { const value = next(); const to = ea(mode, reg, size); to.set(to.get() & value); test(to.get(), size) }
      else if (op >> 8 === 0x0c) { const value = next(); compare(ea(mode, reg, size).get(), value, size) }
      else if (line >= 1 && line <= 3) {
        const bytes = [0, 1, 4, 2][line]
        const value = ea(mode, reg, bytes).get()
        const to = (op >> 6) & 7
        ea(to, high, bytes).set(value)
        if (to !== 1) test(value, bytes)
      } else if (line === 4 && ((op >> 6) & 7) === 7) a[high] = ea(mode, reg, 4).address!
      else if (op >> 8 === 0x42) { ea(mode, reg, size).set(0); test(0, size) }
      else if (op >> 8 === 0x4a) test(ea(mode, reg, size).get(), size)
      else if (op === 0x48e7) { const list = next(); for (let i = 15; i >= 0; i--) if (list & (0x8000 >> i)) push(i < 8 ? d[i] : a[i - 8]) }
      else if (op === 0x4cdf) { const list = next(); for (let i = 0; i < 16; i++) if (list & (1 << i)) { const value = pop(); if (i < 8) d[i] = value; else a[i - 8] = value } }
      else if (line === 5 && mode === 1 && size === 0) { const from = pc; const by = sign(next(), 2); const left = ea(0, reg, 2); left.set(left.get() - 1); if (left.get() !== 0xffff) pc = from + by }
      else if (line === 5 && size) {
        const to = ea(mode, reg, mode === 1 ? 4 : size)
        const value = to.get() + (op & 0x100 ? -(high || 8) : high || 8)
        to.set(value)
        if (mode !== 1) test(value, size)
      } else if (line === 6) {
        const from = pc
        const to = op & 0xff ? from + sign(op & 0xff, 1) : from + sign(next(), 2)
        const kind = (op >> 8) & 15
        if (kind === 1) call(to)
        else if ([true, false, !c && !z, c || z, !c, c, !z, z, !v, v, !n, n, n === v, n !== v, !z && n === v, z || n !== v][kind]) pc = to
      } else if (line === 7) { d[high] = sign(op & 0xff, 1); test(d[high], 4) }
      else if (line === 9 && !(op & 0x100) && size) { const to = ea(0, high, size); to.set(to.get() - ea(mode, reg, size).get()); test(to.get(), size) }
      else if (line === 0xb && !(op & 0x100) && size) compare(ea(0, high, size).get(), ea(mode, reg, size).get(), size)
      else if (line === 0xc && !(op & 0x100) && size) { const to = ea(0, high, size); to.set(to.get() & ea(mode, reg, size).get()); test(to.get(), size) }
      else if (line === 0xd && !(op & 0x100) && size) { const to = ea(0, high, size); to.set(to.get() + ea(mode, reg, size).get()); test(to.get(), size) }
      else throw new Error(`opcode ${op.toString(16)} at ${here.toString(16)}`)
    }
    expect([a[stop ? 1 : 2], a[7]]).toEqual([base, 0xf000])
    result.push(sign(d[0], 2))
    // The goal: one power-play goal more for the scorers, either way.
    if (stop) expect([a[2], load(scorers + 2, 2), load(scorers + 0x24, 2)]).toEqual([scorers, 1, 0])
    team.words = team.words.map((_, i) => load(base + at.words + i * 2, 2))
    team.list = []
    for (let i = 0; load(base + at.list + i, 1) < 0x80; i++) team.list.push(load(base + at.list + i, 1) / 2)
    team.tmap = load(base + 0x24, 2)
  }
}

// ---------------------------------------------------------------- the 65816
function snesTick(rom: Uint8Array, original: Uint8Array, side: 0 | 1): Tick {
  const r16 = (b: Uint8Array, a: number) => b[a] | (b[a + 1] << 8)
  const offset = (bank: number, address: number) => ((bank & 0x7f) << 15) | (address & 0x7fff)
  const bankOf = (at: number) => at >> 15
  const start = find(rom, '8589a90000858fa9') - 7
  const call = find(original, '6b3a99', start) - 4
  expect([rom[start], original[call]]).toEqual([0xa5, 0x22])
  const release = offset(original[call + 3], r16(original, call + 1))
  const list = r16(rom, find(rom, 'a489b9', start) + 3)
  const tmpdst = r16(rom, call - 4)
  const tmap = r16(original, release + Buffer.from(original.subarray(release, release + 120)).indexOf(Buffer.from('85a91a99', 'hex')) + 4)
  return (team) => {
    const ram = new Uint8Array(0x10000)
    const load = (a: number) => ram[a & 0xffff] | (ram[(a + 1) & 0xffff] << 8)
    const store = (a: number, v: number) => void ([ram[a & 0xffff], ram[(a + 1) & 0xffff]] = [v & 0xff, (v >> 8) & 0xff])
    const words = tmpdst + side * 0x34
    team.words.forEach((w, i) => store(words + i * 2, w))
    ;[...team.list.map((p) => p * 2), 0xff].forEach((b, i) => (ram[list + side * 26 + i] = b))
    store(tmap + side * 2, team.tmap)
    store(0x91, side * 2)
    let [a, x, y, z, n, c, pc] = [0x4321, 0x5678, 0x1234, false, false, false, start]
    const stack: number[] = []
    const set = (v: number) => {
      v &= 0xffff
      ;[z, n] = [v === 0, v >= 0x8000]
      return v
    }
    const compare = (from: number, v: number) => void ((c = from >= v), set(from - v))
    const jump = () => offset(rom[pc + 3], r16(rom, pc + 1))
    for (let steps = 0; ; steps++) {
      if (steps > 20000) throw new Error('ran too long')
      const op = rom[pc]
      const b = rom[pc + 1]
      const w = r16(rom, pc + 1)
      const near = () => ((bankOf(pc) << 15) | (w & 0x7fff))
      if (op === 0x22 || op === 0x5c) {
        const to = jump()
        if (op === 0x22) stack.push(pc + 4)
        pc = to
        if (to === release) {
          // What releasepl does for this: the player out, tmap one more; X kept.
          const player = load(0xa5) / 2
          team.released.push(player)
          store(words + player * 2, 0xffff)
          store(tmap + side * 2, load(tmap + side * 2) + 1)
          pc = stack.pop()!
        }
      } else if (op === 0x6b) {
        const to = stack.pop()
        if (to === undefined) break
        pc = to
      } else if (op === 0x4c) pc = near()
      else if (op === 0xea) pc += 1
      else if (op === 0x18) { c = false; pc += 1 }
      else if (op === 0x3a) { a = set(a - 1); pc += 1 }
      else if (op === 0x1a) { a = set(a + 1); pc += 1 }
      else if (op === 0xa8) { y = set(a); pc += 1 }
      else if (op === 0xaa) { x = set(a); pc += 1 }
      else if (op === 0xc8) { y = set(y + 1); pc += 1 }
      else if (op === 0xe8) { x = set(x + 1); pc += 1 }
      else if (op === 0xca) { x = set(x - 1); pc += 1 }
      else if (op === 0x88) { y = set(y - 1); pc += 1 }
      else if (op === 0xda) { stack.push(x); pc += 1 }
      else if (op === 0xfa) { x = set(stack.pop()!); pc += 1 }
      else if (op === 0x5a) { stack.push(y); pc += 1 }
      else if (op === 0x7a) { y = set(stack.pop()!); pc += 1 }
      else if (op === 0x48) { stack.push(a); pc += 1 }
      else if (op === 0x68) { a = set(stack.pop()!); pc += 1 }
      else if (op === 0xe2) {
        // RemovePlayerFromList: sep #$20 / lda abs,y / sta abs,y / rep #$30, a byte moved.
        expect([b, rom[pc + 2], rom[pc + 5], rom[pc + 8], rom[pc + 9]]).toEqual([0x20, 0xb9, 0x99, 0xc2, 0x30])
        const byte = ram[(r16(rom, pc + 3) + y) & 0xffff]
        ram[(r16(rom, pc + 6) + y) & 0xffff] = byte
        a = (a & 0xff00) | byte
        pc += 10
      }
      else if (op === 0xa9) { a = set(w); pc += 3 }
      else if (op === 0xa2) { x = set(w); pc += 3 }
      else if (op === 0xa0) { y = set(w); pc += 3 }
      else if (op === 0xa5) { a = set(load(b)); pc += 2 }
      else if (op === 0xa4) { y = set(load(b)); pc += 2 }
      else if (op === 0xa6) { x = set(load(b)); pc += 2 }
      else if (op === 0x85) { store(b, a); pc += 2 }
      else if (op === 0x84) { store(b, y); pc += 2 }
      else if (op === 0x86) { store(b, x); pc += 2 }
      else if (op === 0x87) { store(load(b), a); pc += 2 }
      else if (op === 0xe6) { store(b, set(load(b) + 1)); pc += 2 }
      else if (op === 0xc6) { store(b, set(load(b) - 1)); pc += 2 }
      else if (op === 0xad) { a = set(load(w)); pc += 3 }
      else if (op === 0x8d) { store(w, a); pc += 3 }
      else if (op === 0xb9) { a = set(load(w + y)); pc += 3 }
      else if (op === 0xbd) { a = set(load(w + x)); pc += 3 }
      else if (op === 0x99) { store(w + y, a); pc += 3 }
      else if (op === 0x9d) { store(w + x, a); pc += 3 }
      else if (op === 0x29) { a = set(a & w); pc += 3 }
      else if (op === 0x09) { a = set(a | w); pc += 3 }
      else if (op === 0x89) { z = (a & w) === 0; pc += 3 }
      else if (op === 0x65) { const sum = a + load(b) + (c ? 1 : 0); c = sum > 0xffff; a = set(sum); pc += 2 }
      else if (op === 0xc5) { compare(a, load(b)); pc += 2 }
      else if (op === 0xc9) { compare(a, w); pc += 3 }
      else if ([0xf0, 0xd0, 0x30, 0x10, 0xb0, 0x90, 0x80].includes(op)) pc += 2 + ({ 0xf0: z, 0xd0: !z, 0x30: n, 0x10: !n, 0xb0: c, 0x90: !c, 0x80: true }[op] ? (b << 24) >> 24 : 0)
      else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
    }
    expect(load(0x91)).toBe(side * 2)
    team.words = team.words.map((_, i) => load(words + i * 2))
    team.list = []
    for (let i = list + side * 26; ram[i] < 0x80; i++) team.list.push(ram[i] / 2)
    team.tmap = load(tmap + side * 2)
  }
}

// After a power-play goal: tmap of the team scored on, its box as it is once the player let out is off the list. The
// Genesis step (and the visitors' power-play goals with it), the team in a1; the SNES one with its inc a / sta.
const genesisGoal = (rom: Uint8Array, site: number, at: GenesisPlaces) => (team: Team) => {
  genesisTick(rom, site, at, site + 8)(team)
  return team.tmap
}
function genesisClock(rom: Uint8Array, start: number, at: GenesisPlaces, short: Team, other: Team): number {
  const result: number[] = []
  genesisTick(rom, start, at, 0, other, result)(short)
  return result[0]
}
function snesGoal(rom: Uint8Array, side: 0 | 1, team: Team): number {
  const site = find(rom, 'e68929ff0085ad898000d0') - 5 + 46
  const start = rom[site] === 0x22 ? ((rom[site + 3] & 0x7f) << 15) | ((rom[site + 1] | (rom[site + 2] << 8)) & 0x7fff) : -1
  if (start < 0) return team.tmap + 1
  return snesCount(rom, start, side, team) + 1
}
// The goal's code alone: A on its return.
function snesCount(rom: Uint8Array, start: number, side: 0 | 1, team: Team): number {
  const r16 = (a: number) => rom[a] | (rom[a + 1] << 8)
  const ram = new Map<number, number>()
  let [a, x, y, z, n, c, pc] = [0, 0x5678, 0, false, false, false, start]
  const kept: number[] = []
  const words = r16(Buffer.from(rom).indexOf(0xb9, start) + 1)
  const tmap = r16(Buffer.from(rom).indexOf(Buffer.from('faa48db9', 'hex'), start) + 4)
  team.words.forEach((w, i) => ram.set(words + side * 0x34 + i * 2, w))
  ram.set(tmap + side * 2, team.tmap)
  ram.set(0x8d, side * 2)
  const load = (at: number) => {
    expect(ram.has(at), at.toString(16)).toBe(true)
    return ram.get(at)!
  }
  const set = (v: number) => {
    v &= 0xffff
    ;[z, n] = [v === 0, v >= 0x8000]
    return v
  }
  for (let steps = 0; steps < 1000; steps++) {
    const [op, b, w] = [rom[pc], rom[pc + 1], r16(pc + 1)]
    if (op === 0x6b) {
      expect([x, y, kept.length]).toEqual([0x5678, side * 2, 0])
      return a
    } else if (op === 0xda) { kept.push(x); pc += 1 }
    else if (op === 0xfa) { x = set(kept.pop()!); pc += 1 }
    else if (op === 0xa9) { a = set(w); pc += 3 }
    else if (op === 0xa2) { x = set(w); pc += 3 }
    else if (op === 0x85) { ram.set(b, a); pc += 2 }
    else if (op === 0xa5) { a = set(load(b)); pc += 2 }
    else if (op === 0xa4) { y = set(load(b)); pc += 2 }
    else if (op === 0xc6) { ram.set(b, set(load(b) - 1)); pc += 2 }
    else if (op === 0xb9) { a = set(load(w + y)); pc += 3 }
    else if (op === 0x89) { z = (a & w) === 0; pc += 3 }
    else if (op === 0xc9) { c = a >= w; set(a - w); pc += 3 }
    else if (op === 0xc5) { c = a >= load(b); set(a - load(b)); pc += 2 }
    else if (op === 0xa8) { y = set(a); pc += 1 }
    else if (op === 0xc8) { y = set(y + 1); pc += 1 }
    else if (op === 0xca) { x = set(x - 1); pc += 1 }
    else if (op === 0x3a) { a = set(a - 1); pc += 1 }
    else if ([0xf0, 0xd0, 0x30, 0x10, 0x90].includes(op)) pc += 2 + ({ 0xf0: z, 0xd0: !z, 0x30: n, 0x10: !n, 0x90: !c }[op] ? (b << 24) >> 24 : 0)
    else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}
// How many were off before the goal, and who is left.
function checkGoals(without: (team: Team) => number, withIt: (team: Team) => number) {
  const after = (left: InBox, off: number) => ({ ...box(left), tmap: skaters(off) })
  expect([without(after([], 1)), withIt(after([], 1))]).toEqual([6, 6])
  expect([without(after([[A, 90]], 2)), withIt(after([[A, 90]], 2))]).toEqual([5, 5])
  expect([without(after([[FIGHTER, 290], [B, 120]], 3)), withIt(after([[FIGHTER, 290], [B, 120]], 3))]).toEqual([5, 4])
  // The paired do not count.
  expect(withIt(after([[FIGHTER, 290], [B, 0x4000 + 120]], 2))).toBe(5)
}

// ------------------------------------------------------------------ the box
const skaters = (serving: number) => 6 - Math.min(2, serving)
function box(inBox: InBox): Team {
  const words = Array.from({ length: 26 }, (_, i): number => ([0, 2, 3, 5].includes(i) ? 0xffff : 0xfffe))
  for (const [player, word] of inBox) words[player] = word
  return { words, list: inBox.map(([player]) => player), tmap: skaters(inBox.filter(([, word]) => !(word & 0x4000)).length), released: [] }
}
// tmap after each second, where it changes: [second, tmap].
function run(tick: Tick, inBox: InBox, seconds = 900): [number, number][] {
  const team = box(inBox)
  const out: [number, number][] = []
  for (let second = 1; second <= seconds && team.list.length; second++) {
    const before = team.tmap
    tick(team)
    if (team.tmap !== before) out.push([second, team.tmap])
  }
  return out
}
const [FIGHTER, A, B, C] = [7, 11, 13, 25]

// The same numbers each time: a small generator.
function randoms(seed: number) {
  return (below: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
    return (seed >>> 8) % below
  }
}
// Up to five in the box, of any times: after every second the team is short one for each still serving, two at most.
function checkMany(tick: Tick, hurtWaits: boolean) {
  const random = randoms(94)
  for (let game = 0; game < 120; game++) {
    const players = [FIGHTER, A, B, C, 17].slice(0, 1 + random(5))
    let hurt = hurtWaits && random(2) ? FIGHTER : -1
    const inBox = players.map((player): [number, number] => [player, (player === hurt ? 0x1000 : 0) + 1 + random(12) * (1 + random(3))])
    // One of them can be paired with a player of the other team, as after two minors together.
    const paired = random(4) === 0 ? players[players.length - 1] : -1
    if (paired !== hurt) for (const entry of inBox) if (entry[0] === paired) entry[1] |= 0x4000
    // In any order.
    for (let i = inBox.length - 1; i > 0; i--) {
      const j = random(i + 1)
      ;[inBox[i], inBox[j]] = [inBox[j], inBox[i]]
    }
    const team = box(inBox)
    for (let second = 1; second < 300 && team.list.length; second++) {
      const [listed, words] = [team.list.slice(), team.words.slice()]
      tick(team)
      // The game leaves its routine as a player who runs on their own comes out, so one before them in the list whose
      // time ended in that very second is not let out till the next stoppage. The original's.
      const own = listed.some((p) => (words[p] & 0x5000) !== 0 && !team.list.includes(p))
      if (own && listed.some((p) => (words[p] & 0x5000) === 0 && team.words[p] === 0 && words[p] === 1)) break
      const serving = team.list.filter((p) => !(team.words[p] & 0x4000))
      // A hurt fighter's last second, 0 left: either.
      const ending = serving.filter((p) => team.words[p] === 0x1000).length
      if (!serving.includes(hurt)) hurt = -1
      const context = JSON.stringify({ inBox, second, list: team.list, words: team.list.map((p) => team.words[p]) })
      expect(team.tmap, context).toBeGreaterThanOrEqual(skaters(serving.length))
      expect(team.tmap, context).toBeLessThanOrEqual(skaters(serving.length - ending))
    }
  }
}
function checkGame(without: Tick, withIt: Tick, hurt: boolean) {
  // A 5-minute fighter and two minors: the first minor ends with two still off.
  const three: InBox = [[FIGHTER, 290], [A, 60], [B, 120]]
  expect(run(without, three)[0]).toEqual([60, 5])
  expect(run(withIt, three)).toEqual([[180, 5], [290, 6]])
  // One, two, and the first two of three together, as in the original.
  for (const same of [[[A, 60]], [[A, 60], [B, 100]], [[A, 100], [B, 60]], [[A, 60], [B, 60]], [[A, 60], [B, 60], [C, 90]]] as InBox[]) {
    expect(run(withIt, same)).toEqual(run(without, same))
  }
  checkMany(withIt, hurt)
}

describe('fights 4 on 4: a skater comes out only where the team is owed one', () => {
  const builds = ['NHL94.smc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc'].filter(has)
  it.each(builds)('%s', (name) => {
    const fights = buildRom(applySnesHacks(open(name), name === 'NHL94.smc' ? { fighting: true } : {}))
    const on = buildRom(applySnesHacks(openRom(fights), { fightsFour: true }))
    for (const side of [0, 1] as const) checkGame(snesTick(fights, fights, side), snesTick(on, fights, side), false)
    for (const side of [0, 1] as const) checkGoals((team) => snesGoal(fights, side, team), (team) => snesGoal(on, side, team))
  })

  it.skipIf(!has('nhl94.bin'))('NHL 94 Genesis, with a hurt fighter too', () => {
    const fights = buildRom(applyHacks(open('nhl94.bin'), { ...NO_HACKS, fighting: 'on' }))
    const on = buildRom(applyHacks(open('nhl94.bin'), { ...NO_HACKS, fighting: 'on', fightsFour: true }))
    const start = find(on, '41ea009a327cbfa4')
    const at = { list: 0x9a, words: 0x66, release: 0x129d2, setPlList: 0x15832, sfx: 0x11132 }
    checkGame(genesisTick(fights, start, at), genesisTick(on, start, at), true)
    checkGoals(genesisGoal(fights, 0x1288a, at), genesisGoal(on, 0x1288a, at))
    // The power play clock: GetLowestPen's time for the short team's box and the other's.
    const clock = (rom: Uint8Array, short: InBox, other: InBox) => genesisClock(rom, 0x12a2e, at, box(short), box(other))
    const H = 0x1000
    for (const rom of [fights, on]) {
      expect(clock(rom, [[A, 75]], [])).toBe(75)
      // A fighter and an instigator against a fighter: the instigator's.
      expect(clock(rom, [[FIGHTER, 290], [A, 110]], [[FIGHTER, 290]])).toBe(110)
      expect(clock(rom, [[A, 60], [B, 100]], [[FIGHTER, 80]])).toBe(60)
      expect(clock(rom, [[FIGHTER, 0x4000 + 290], [A, 110]], [[FIGHTER, 0x4000 + 290]])).toBe(110)
    }
    // Hurt: the same times with the option on, and 0 without it.
    expect([clock(fights, [[FIGHTER, H + 290], [A, 110]], [[FIGHTER, 290]]), clock(on, [[FIGHTER, H + 290], [A, 110]], [[FIGHTER, 290]])]).toEqual([0, 110])
    expect(clock(on, [[FIGHTER, 290], [A, 110]], [[FIGHTER, H + 290]])).toBe(110)
    expect(clock(on, [[FIGHTER, H + 290], [A, 110]], [[FIGHTER, H + 290]])).toBe(110)
    expect(clock(on, [[FIGHTER, H + 75]], [])).toBe(75)
    // A time run out, and the coincidental hurt: passed over.
    expect(clock(on, [[FIGHTER, H], [A, 110]], [])).toBe(110)
    expect(clock(on, [[FIGHTER, 0x4000 + H + 290], [A, 110]], [])).toBe(110)
  })

  it.skipIf(!has('NHL95/NHL_95.bin'))('NHL 95', () => {
    const fights = buildRom(applyNhl95Hacks(open('NHL95/NHL_95.bin'), { fighting: true }))
    const on = buildRom(applyNhl95Hacks(openRom(fights), { fightsFour: true }))
    const start = find(on, '41ea009c327cbbaa')
    const at = { list: 0x9c, words: 0x68, release: 0x8963c, sfx: 0x677ac }
    checkGame(genesisTick(fights, start, at), genesisTick(on, start, at), false)
    checkGoals(genesisGoal(fights, 0x8c67a, at), genesisGoal(on, 0x8c67a, at))
  })
})
