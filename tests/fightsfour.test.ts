import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NO_HACKS } from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks, Nhl95HackError } from '../src/core/nhl95hacks'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { findSnesPairing } from '../src/core/snesfightpairing'
import { applySnesHacks, detectSnesHacks, SnesHackError } from '../src/core/sneshacks'
import { nhl94Rules, nhl95Rules } from '../src/hackdraft'
import { expectSameBytes } from './samebytes'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const has = (name: string) => existsSync(path(name))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const hex = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
const find = (b: Uint8Array, pattern: string) => {
  const at = Buffer.from(b).indexOf(Buffer.from(pattern.replace(/ /g, ''), 'hex'))
  expect(at, pattern).toBeGreaterThan(0)
  return at
}
const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8)

// ---------------------------------------------------------------- the SNES
interface Out {
  // The player who comes out, as releasepl's d3, and the states after.
  player: number
  states: Map<number, number>
  tmap: number
}
interface Box {
  team: 0 | 1
  player: number
  hurt: boolean
  // The six places SetPlList gives (roster number from 1, position), and the states of players not at 0.
  list: [number, number][]
  states: Record<number, number>
  tmap: number
  // Players a line change is bringing on, by the team's object (0 to 5).
  coming?: Record<number, number>
}
// Runs releasepl's jsl on a small 65816 simulator, SetPlList answered by the test.
function snesRelease(rom: Uint8Array, site: number, box: Box): Out {
  expect(rom[site]).toBe(0x22)
  expect(rom[site + 4]).toBe(0xea)
  const mem = new Map<number, number>()
  const read = (at: number) => (mem.get(at) ?? 0) | ((mem.get(at + 1) ?? 0) << 8)
  const write = (at: number, v: number) => void (mem.set(at, v & 0xff), mem.set(at + 1, (v >> 8) & 0xff))
  const long = (at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)
  // The build's own addresses.
  const tmap = u16(rom, site + 8)
  // FightInjuredKeep: phx / phy / ldx #$33 / lda.l fightinj,x / and #$FF / beq / txa / asl / tay / lda tmpdst,y.
  const keep = find(rom, 'da5aa23300bf')
  expect(hex(rom, keep + 9, 3) + hex(rom, keep + 14, 4)).toBe('29ff008a0aa8b9')
  const tmpdst = u16(rom, keep + 18)
  const fightinj = long(keep + 6)
  const setpersonel = rom.findIndex((_, i) => rom[i] === 0x22 && hex(rom, i + 4, 6) === 'a9050085b5a9' && hex(rom, i + 12, 3) === '859ba9')
  const plList = (rom[setpersonel + 10] << 16) | u16(rom, setpersonel + 15)
  const at = (player: number) => tmpdst + (box.team ? 0x34 : 0) + player * 2
  for (const [player, state] of Object.entries(box.states)) write(at(Number(player)), state)
  write(tmap + box.team * 2, box.tmap)
  if (box.hurt) mem.set(fightinj + (box.team ? 26 : 0) + box.player, 1)
  write(0x91, box.team * 2)
  write(0xa5, box.player * 2)
  // setpersonel's start: ldx tmsort,y, then newpos and newpnum -1 for six objects. The other team's all want player 9.
  const six = find(rom, 'a9050085b5a9ffff9d') - 5
  expect([rom[six], rom[six + 16], hex(rom, six + 19, 2)]).toEqual([0xbe, 0x9d, 'e8e8'])
  const [tmsort, newpnum] = [u16(rom, six + 1), u16(rom, six + 17)]
  write(tmsort, 0)
  write(tmsort + 2, 12)
  for (let i = 0; i < 6; i++) {
    write(newpnum + box.team * 12 + i * 2, box.coming?.[i] ?? 0xffff)
    write(newpnum + (1 - box.team) * 12 + i * 2, 9)
  }
  for (const [dp, v] of [[0xb5, 0x1111], [0xb9, 0x2222], [0x99, 0x3333], [0x9b, 0x4444]]) write(dp, v)
  const stack: number[] = []
  let [a, x, y, z, n, c, called] = [0, 0x0a, 0x77, false, false, false, 0]
  const flags = (v: number) => void ([z, n] = [(v & 0xffff) === 0, (v & 0x8000) !== 0])
  const offset = (address: number) => (((address >> 16) & 0x7f) << 15) | (address & 0x7fff)
  let pc = offset(long(site + 1))
  for (let steps = 0; steps < 400; steps++) {
    const op = rom[pc]
    const b = rom[pc + 1]
    const w = u16(rom, pc + 1)
    if (op === 0xa5) { a = read(b); flags(a); pc += 2 }
    else if (op === 0xa4) { y = read(b); flags(y); pc += 2 }
    else if (op === 0x85) { write(b, a); pc += 2 }
    else if (op === 0xa9) { a = w; flags(a); pc += 3 }
    else if (op === 0xa2) { x = w; flags(x); pc += 3 }
    else if (op === 0xa0) { y = w; flags(y); pc += 3 }
    else if (op === 0xb9) { a = read(w + y); flags(a); pc += 3 }
    else if (op === 0xbe) { x = read(w + y); flags(x); pc += 3 }
    else if (op === 0xdd) { const v = read(w + x); flags(a - v); c = a >= v; pc += 3 }
    else if (op === 0xe8) { x = (x + 1) & 0xffff; flags(x); pc += 1 }
    else if (op === 0x88) { y = (y - 1) & 0xffff; flags(y); pc += 1 }
    else if (op === 0x99) { write(w + y, a); pc += 3 }
    else if (op === 0xbf) { a = read(long(pc + 1) + x); flags(a); pc += 4 }
    else if (op === 0x29) { a &= w; flags(a); pc += 3 }
    else if (op === 0xc9) { flags(a - w); c = a >= w; pc += 3 }
    else if (op === 0x18) { c = false; pc += 1 }
    else if (op === 0x69 || op === 0x65) {
      const sum = a + (op === 0x69 ? w : read(b)) + (c ? 1 : 0)
      a = sum & 0xffff; c = sum > 0xffff; flags(a); pc += op === 0x69 ? 3 : 2
    }
    else if (op === 0x4a) { c = (a & 1) === 1; a >>= 1; flags(a); pc += 1 }
    else if (op === 0x0a) { c = (a & 0x8000) !== 0; a = (a << 1) & 0xffff; flags(a); pc += 1 }
    else if (op === 0x1a) { a = (a + 1) & 0xffff; flags(a); pc += 1 }
    else if (op === 0x3a) { a = (a - 1) & 0xffff; flags(a); pc += 1 }
    else if (op === 0xca) { x = (x - 1) & 0xffff; flags(x); pc += 1 }
    else if (op === 0xa8) { y = a; flags(y); pc += 1 }
    else if (op === 0xaa) { x = a; flags(x); pc += 1 }
    else if (op === 0xda) { stack.push(x); pc += 1 }
    else if (op === 0x5a) { stack.push(y); pc += 1 }
    else if (op === 0xd4) { stack.push(read(b)); pc += 2 }
    else if (op === 0xfa) { x = stack.pop()!; flags(x); pc += 1 }
    else if (op === 0x7a) { y = stack.pop()!; flags(y); pc += 1 }
    else if (op === 0x68) { a = stack.pop()!; flags(a); pc += 1 }
    else if (op === 0x22) {
      // SetPlList, as setpersonel calls it: for one skater more, the hurt player out for the game.
      expect(hex(rom, pc, 4)).toBe(hex(rom, setpersonel, 4))
      expect(read(tmap + box.team * 2)).toBe(box.tmap + 1)
      expect(read(at(box.player))).toBe(0xfffc)
      box.list.forEach(([number, position], i) => {
        mem.set(plList + i, number)
        mem.set(plList + 6 + i, position)
      })
      for (const dp of [0x89, 0x8d, 0x99, 0x9b, 0xa5, 0xa9, 0xb1, 0xb5, 0xb9, 0xc5]) write(dp, 0xdead)
      called++
      ;[a, x, y] = [0xdead, 0xbeef, 0xcafe]
      pc += 4
    }
    else if ([0xf0, 0xd0, 0x10, 0x80].includes(op)) pc += 2 + ((op === 0xf0 ? z : op === 0xd0 ? !z : op === 0x10 ? !n : true) ? (b << 24) >> 24 : 0)
    else if (op === 0x6b) {
      // What releasepl goes on with, and does not save itself.
      expect(stack).toEqual([])
      expect([x, read(0x91), read(0xb5), read(0xb9), read(0x99), read(0x9b)]).toEqual([0x0a, box.team * 2, 0x1111, 0x2222, 0x3333, 0x4444])
      expect(called).toBe(box.hurt ? 1 : 0)
      const states = new Map(Array.from({ length: 26 }, (_, player) => [player, read(at(player))] as [number, number]))
      return { player: read(0xb1), states, tmap: read(tmap + box.team * 2) }
    } else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}

const [ICE, BENCH, OUT] = [0xffff, 0xfffe, 0xfffc]
// A goalie and three skaters on the ice; the fifth place's player hurt, so SetPlList has its stand-in, player 9.
const LIST: [number, number][] = [[1, 0], [3, 1], [4, 2], [6, 4], [10, 3], [0, 0]]
const STATES = { 0: ICE, 2: ICE, 3: ICE, 5: ICE, 9: BENCH, 12: BENCH, 14: 0x40 }

const BUILDS = ['NHL94.smc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc'].filter(has)
describe.skipIf(!has('NHL94.smc'))('SNES: fights 4 on 4', () => {
  it.each(BUILDS)('%s: goes in and comes out with the fights, and reads back', (name) => {
    const rom = name === 'NHL94.smc' ? reopen(applySnesHacks(open(name), { fighting: true })) : open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.choices.fightsFour).toBe(false)
    expect(before.unknown).not.toContain('fightsFour')
    const on = reopen(applySnesHacks(rom, { fightsFour: true }))
    const after = detectSnesHacks(on.bytes)
    expect(after.choices).toEqual({ ...before.choices, fightsFour: true })
    expect(after.unknown).toEqual(before.unknown)
    // FightCoincidental's branch a bra, whatever the fights' time.
    expect(findSnesPairing(on.bytes)).toMatchObject({ byPenalty: false, off: true })
    const timed = reopen(applySnesHacks(on, {}, false, { fightTime: 120 }))
    expect(findSnesPairing(timed.bytes)).toMatchObject({ byPenalty: true, off: true })
    expect(detectSnesHacks(timed.bytes).choices).toEqual({ ...after.choices, fightTime: true })
    // Off again: 5 on 5 at the fights' time.
    const five = reopen(applySnesHacks(timed, { fightsFour: false }))
    expect(findSnesPairing(five.bytes)).toMatchObject({ byPenalty: true, off: false })
    expect(detectSnesHacks(five.bytes).choices).toEqual({ ...before.choices, fightTime: true })
    expectSameBytes(buildRom(applySnesHacks(timed, { fightsFour: false }, false, { fightTime: 0 })), buildRom(rom))
    expectSameBytes(buildRom(applySnesHacks(on, { fightsFour: false })), buildRom(rom))
  })

  it.each(BUILDS)('%s: works with the options that share its places, in either order', (name) => {
    const rom = open(name)
    const base = name === 'NHL94.smc' ? { fighting: true } : {}
    const others = { ...base, releaseFix: true, fightMomentum: true, fightOnce: true, shootoutInjuries: true, injuryBonus: true }
    const a = reopen(applySnesHacks(reopen(applySnesHacks(rom, others, false, { threeOnThree: 1 })), { fightsFour: true }))
    const b = reopen(applySnesHacks(reopen(applySnesHacks(rom, { ...base, fightsFour: true })), others, false, { threeOnThree: 1 }))
    for (const p of [a, b]) {
      const state = detectSnesHacks(p.bytes)
      expect(state.choices).toMatchObject({ ...others, fightsFour: true, threeOnThree: true })
      expectSameBytes(buildRom(applySnesHacks(p, { fightsFour: false })), buildRom(applySnesHacks(p, { fightsFour: false, fightOnce: true })))
      const off = applySnesHacks(p, { ...Object.fromEntries(Object.keys(others).map((hack) => [hack, detectSnesHacks(rom.bytes).choices[hack as 'fighting']])), fightsFour: false }, false, { threeOnThree: 0 })
      expectSameBytes(buildRom(off), buildRom(rom))
    }
  })

  it('needs fights, and goes out with them', () => {
    const rom = open('NHL94.smc')
    expect(detectSnesHacks(rom.bytes).unknown).not.toContain('fightsFour')
    expect(() => applySnesHacks(rom, { fightsFour: true })).toThrow(SnesHackError)
    const on = applySnesHacks(rom, { fighting: true, fightsFour: true })
    expect(() => applySnesHacks(on, { fighting: false })).toThrow(SnesHackError)
    expectSameBytes(buildRom(applySnesHacks(on, { fighting: false, fightsFour: false })), buildRom(rom))
  })

  it.each(BUILDS)('%s: a hurt fighter stays out and a substitute leaves the box; anyone else comes out as before', (name) => {
    const rom = applySnesHacks(open(name), { ...(name === 'NHL94.smc' ? { fighting: true } : {}), fightsFour: true }).bytes
    const site = rom.findIndex((_, i) => rom[i] === 0x10 && rom[i + 1] === 0xf9 && rom[i + 2] === 0x22 && rom[i + 6] === 0xea && rom[i + 7] === 0xa4 && rom[i + 8] === 0x91) + 2
    for (const team of [0, 1] as const) {
      const box: Box = { team, player: 7, hurt: false, list: LIST, states: STATES, tmap: 4 }
      const healthy = snesRelease(rom, site, box)
      expect([healthy.player, healthy.states.get(7), healthy.tmap]).toEqual([7, 0, 4])
      const hurt = snesRelease(rom, site, { ...box, hurt: true })
      // Player 9, as from the box (0), which setplayer then puts on the ice.
      expect([hurt.player, hurt.states.get(9), hurt.states.get(7), hurt.tmap]).toEqual([9, 0, OUT, 4])
      expect(hurt.states.get(12)).toBe(BENCH)
      // Players 9 and 11 wanted, one of them on the way in a line change (by each of the six): the other.
      const list: [number, number][] = [[1, 0], [3, 1], [12, 2], [6, 4], [10, 3], [0, 0]]
      for (let i = 0; i < 6; i++) {
        for (const [on, out] of [[9, 11], [11, 9]]) {
          const change = snesRelease(rom, site, { ...box, hurt: true, list, states: { ...STATES, 11: BENCH }, coming: { [i]: on } })
          expect([change.player, change.states.get(out), change.states.get(on), change.states.get(7)]).toEqual([out, 0, BENCH, OUT])
        }
      }
      // A goalie on the bench is no substitute, nor is an empty place: the hurt player comes out, as without the option.
      const none = snesRelease(rom, site, { ...box, hurt: true, list: [[2, 0], [3, 1], [4, 2], [6, 4], [0, 3], [0, 0]], states: { ...STATES, 1: BENCH } })
      expect([none.player, none.states.get(7), none.states.get(1)]).toEqual([7, 0, BENCH])
    }
  })
})

// ------------------------------------------------ who a power-play goal lets out
// The players in the box in the order they went in, with their box time words: who comes out, or null. The whole of
// PenGoalStuff's loop on a small simulator, from the step the option changes to the store that lets the player out.
type InBox = [player: number, word: number][]
function snesGoal(rom: Uint8Array, team: 0 | 1, box: InBox): number | null {
  const at = Buffer.from(rom).indexOf(Buffer.from('e68929ff0085ad898000d0', 'hex')) - 5
  expect(at).toBeGreaterThan(0)
  const offset = (address: number) => (((address >> 16) & 0x7f) << 15) | (address & 0x7fff)
  const inIt = rom[at] === 0x22
  const list = u16(rom, inIt ? offset(rom[at + 1] | (rom[at + 2] << 8) | (rom[at + 3] << 16)) + 8 : at + 3)
  const tmpdst = u16(rom, at + 29)
  const mem = new Map<number, number>()
  const read = (a: number) => (mem.get(a) ?? 0) | ((mem.get(a + 1) ?? 0) << 8)
  const write = (a: number, v: number) => void (mem.set(a, v & 0xff), mem.set(a + 1, (v >> 8) & 0xff))
  box.forEach(([player, word], i) => {
    mem.set(list + team * 26 + i, player * 2)
    write(tmpdst + team * 0x34 + player * 2, word)
  })
  mem.set(list + team * 26 + box.length, 0xff)
  write(0x89, team * 26)
  write(0x8d, team * 2)
  let [a, y, z, c, pc, back] = [0x4321, 0, false, false, at, -1]
  const flags = (v: number) => void (z = (v & 0xffff) === 0)
  const exit = at + 17 + rom[at + 16]
  for (let steps = 0; steps < 2000; steps++) {
    if (pc === exit) return null
    const op = rom[pc]
    const b = rom[pc + 1]
    const w = u16(rom, pc + 1)
    if (op === 0x22) { back = pc + 4; pc = offset(w | (rom[pc + 3] << 16)) }
    else if (op === 0x6b) { pc = back; back = -1 }
    else if (op === 0xea) pc += 1
    else if (op === 0xa5) { a = read(b); flags(a); pc += 2 }
    else if (op === 0xa4) { y = read(b); flags(y); pc += 2 }
    else if (op === 0x85) { write(b, a); pc += 2 }
    else if (op === 0xe6) { write(b, read(b) + 1); flags(read(b)); pc += 2 }
    else if (op === 0xa9) { a = w; flags(a); pc += 3 }
    else if (op === 0xb9) { a = read(w + y); flags(a); pc += 3 }
    else if (op === 0x29) { a &= w; flags(a); pc += 3 }
    else if (op === 0x89) { z = (a & w) === 0; pc += 3 }
    else if (op === 0x18) { c = false; pc += 1 }
    else if (op === 0x65) { const v = a + read(b) + (c ? 1 : 0); c = v > 0xffff; a = v & 0xffff; flags(a); pc += 2 }
    else if (op === 0xc5) { c = a >= read(b); flags(a - read(b)); pc += 2 }
    else if (op === 0xc9) { c = a >= w; flags(a - w); pc += 3 }
    else if (op === 0xa8) { y = a; flags(y); pc += 1 }
    else if ([0xf0, 0xd0, 0xb0, 0x80].includes(op)) pc += 2 + ({ 0xf0: z, 0xd0: !z, 0xb0: c, 0x80: true }[op] ? (b << 24) >> 24 : 0)
    else if (op === 0x99) {
      // sta tmpdst,y, A 0: let out. a0 is past their place, which RemovePlayerFromList takes out.
      const player = (y - team * 0x34) / 2
      expect([w, a, back]).toEqual([tmpdst, 0, -1])
      expect(box[read(0x89) - team * 26 - 1][0]).toBe(player)
      return player
    } else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}
function genesisGoal(rom: Uint8Array, at: number, box: InBox): number | null {
  const r16 = (a: number) => (rom[a] << 8) | rom[a + 1]
  const list = [...box.map(([player]) => player * 2), 0xff]
  const words = new Map(box.map(([player, word]) => [player * 2, word]))
  const d = [0x1111, 0x2222, 0x3333]
  let [a0, a3, pc, back, n, z, c] = [0, 0x7777, at, -1, false, false, false]
  const kept: number[] = []
  const exit = at + (r16(at) === 0x4eb9 ? 8 + rom[at + 7] : 6 + r16(at + 6))
  const flags = (v: number, sign: number) => void ([z, n] = [(v & (sign * 2 - 1)) === 0, (v & sign) !== 0])
  const branch = (taken: boolean) => {
    const short = rom[pc + 1]
    pc += taken ? 2 + (short ? (short << 24) >> 24 : (r16(pc + 2) << 16) >> 16) : short ? 2 : 4
  }
  for (let steps = 0; steps < 2000; steps++) {
    if (pc === exit) return null
    const op = r16(pc)
    const word = () => words.get(d[2])!
    if (op === 0x4eb9) { back = pc + 6; pc = r16(pc + 2) * 65536 + r16(pc + 4) }
    else if (op === 0x4e75) { expect([a3, kept.length]).toEqual([0x7777, 0]); pc = back }
    else if (op === 0x2f0b) { kept.push(a3); pc += 2 }
    else if (op === 0x265f) { a3 = kept.pop()!; pc += 2 }
    else if (op === 0x2648) { a3 = a0; pc += 2 }
    else if (op === 0x323c) { d[1] = r16(pc + 2); pc += 4 }
    else if (op === 0x4242) { d[2] = 0; pc += 2 }
    else if (op === 0x1418) { d[2] = list[a0++]; flags(d[2], 0x80); pc += 2 }
    else if (op === 0x141b) { d[2] = list[a3++]; flags(d[2], 0x80); pc += 2 }
    else if (op >> 8 === 0x70) { d[0] = op & 0xff; pc += 2 }
    else if (op === 0xc031) { d[0] &= word() >> 8; flags(d[0], 0x80); pc += 4 }
    else if (op === 0x0831) { z = ((word() >> (8 + r16(pc + 2))) & 1) === 0; pc += 6 }
    else if (op === 0x3031) { d[0] = word(); flags(d[0], 0x8000); pc += 4 }
    else if (op === 0x0240) { d[0] &= r16(pc + 2); flags(d[0], 0x8000); pc += 4 }
    else if (op === 0xb041) { c = d[0] < d[1]; flags(d[0] - d[1], 0x8000); pc += 2 }
    else if (op === 0x3200) { d[1] = d[0]; pc += 2 }
    else if (op === 0x41eb) { a0 = a3 + ((r16(pc + 2) << 16) >> 16); pc += 4 }
    else if (op === 0x0c41) { z = d[1] === r16(pc + 2); pc += 4 }
    else if (op === 0x74ff) { d[2] = 0xffff; flags(0xff, 0x80); pc += 2 }
    else if (op === 0x4271 || op === 0x0271) {
      // clr.w tmpdst(a1,d2.w), or andi.w #$1000 (a hurt player out for the game): let out.
      if (op === 0x0271) expect(hex(rom, pc + 2, 10)).toBe('100020664e714e714e71')
      expect(back === -1 || pc > at).toBe(true)
      expect(box[a0 - 1][0]).toBe(d[2] / 2)
      return d[2] / 2
    } else if (op >> 12 === 6) branch({ 0: true, 4: !c, 6: !z, 7: z, 11: n }[(op >> 8) & 15]!)
    else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}
const [FIGHTER, SERVER, OTHER] = [7, 11, 25]
function checkGoals(without: (box: InBox) => number | null, withIt: (box: InBox) => number | null) {
  // The instigator's team, a minute after a 5-minute fight.
  expect([without([[FIGHTER, 240], [SERVER, 60]]), withIt([[FIGHTER, 240], [SERVER, 60]])]).toEqual([FIGHTER, SERVER])
  // A minor from before the fight, one from after it, and the last to come in.
  expect(withIt([[OTHER, 30], [FIGHTER, 290]])).toBe(OTHER)
  expect(withIt([[FIGHTER, 200], [OTHER, 110], [SERVER, 115]])).toBe(OTHER)
  expect(withIt([[FIGHTER, 200], [OTHER, 120], [SERVER, 30]])).toBe(SERVER)
  // The same time (2-minute fights): the first, as before.
  expect([without([[FIGHTER, 60], [SERVER, 60]]), withIt([[FIGHTER, 60], [SERVER, 60]])]).toEqual([FIGHTER, FIGHTER])
  // Never the coincidental; no one but those, and no one at all.
  expect(withIt([[FIGHTER, 0x4000 + 10], [SERVER, 100]])).toBe(SERVER)
  expect(withIt([[SERVER, 100], [FIGHTER, 0x4000 + 10]])).toBe(SERVER)
  expect(withIt([[FIGHTER, 0x4000 + 10], [OTHER, 0x4000 + 20]])).toBeNull()
  expect([without([]), withIt([])]).toEqual([null, null])
  // Just called ($2000), the first place on the roster and an 11-minute time.
  expect(withIt([[0, 0x2000 + 660], [1, 0x2000 + 659]])).toBe(1)
}

describe('fights 4 on 4: a power-play goal lets out the one with the least time left', () => {
  it.each(BUILDS)('%s', (name) => {
    const fights = applySnesHacks(open(name), name === 'NHL94.smc' ? { fighting: true } : {})
    const on = applySnesHacks(fights, { fightsFour: true })
    for (const team of [0, 1] as const) checkGoals((box) => snesGoal(fights.bytes, team, box), (box) => snesGoal(on.bytes, team, box))
  })
  it.skipIf(!has('NHL94.bin'))('NHL 94 Genesis', () => {
    const fights = buildRom(applyHacks(open('NHL94.bin'), { ...NO_HACKS, fighting: 'on' }))
    const on = buildRom(applyHacks(open('NHL94.bin'), { ...NO_HACKS, fighting: 'on', fightsFour: true }))
    checkGoals((box) => genesisGoal(fights, 0x1286c, box), (box) => genesisGoal(on, 0x1286c, box))
    // A hurt fighter as anyone else.
    expect(genesisGoal(on, 0x1286c, [[FIGHTER, 0x1000 + 20], [SERVER, 60]])).toBe(FIGHTER)
    expect(genesisGoal(on, 0x1286c, [[FIGHTER, 0x1000 + 200], [SERVER, 60]])).toBe(SERVER)
    expect(genesisGoal(on, 0x1286c, [[FIGHTER, 0x1000 + 20]])).toBe(FIGHTER)
  })
  it.skipIf(!has('NHL95/NHL_95.bin'))('NHL 95', () => {
    const fights = buildRom(applyNhl95Hacks(open('NHL95/NHL_95.bin'), { fighting: true }))
    const on = buildRom(applyNhl95Hacks(open('NHL95/NHL_95.bin'), { fighting: true, fightsFour: true }))
    checkGoals((box) => genesisGoal(fights, 0x8c65c, box), (box) => genesisGoal(on, 0x8c65c, box))
  })
})

// ------------------------------------------------------------- the Genesis
interface Out94 {
  released: number | null
  words: Map<number, number>
  tmap: number
}
// Runs the code at the end of a hurt player's time on a small 68000 simulator, SetPlList and releasepl answered here.
function run94(rom: Uint8Array, word: number, tmap: number, list: [number, number][], states: Record<number, number>, coming: Record<number, number> = {}): Out94 {
  const r16 = (at: number) => (rom[at] << 8) | rom[at + 1]
  const r32 = (at: number) => r16(at) * 65536 + r16(at + 2)
  const s8 = (v: number) => (v << 24) >> 24
  const s16 = (v: number) => (v << 16) >> 16
  expect(r16(0x1297e)).toBe(0x4eb9)
  const words = new Map<number, number>(Object.entries(states).map(([p, s]) => [Number(p) * 2, s]))
  words.set(14, word)
  const d = [14, 0, 0, 0, 0]
  const kept: number[][] = []
  let object = 0
  let [pc, z, n, released, size] = [r32(0x12980), false, false, null as number | null, tmap]
  const flags = (v: number) => void ([z, n] = [(v & 0xffff) === 0, (v & 0x8000) !== 0])
  const state = (i: number) => words.get(i) ?? 0
  for (let steps = 0; steps < 200; steps++) {
    const op = r16(pc)
    const next = r16(pc + 2)
    if ((op === 0x3432 || op === 0x3232) && next === 0x66) { const v = state(d[0]); d[op === 0x3432 ? 2 : 1] = v; flags(v); pc += 4 }
    else if (op === 0x35bc && r16(pc + 4) === 0x66) { words.set(d[0], next); flags(next); pc += 6 }
    else if (op === 0x0802) { z = ((d[2] >> next) & 1) === 0; pc += 4 }
    else if (op === 0x0c6a && r16(pc + 4) === 0x24) { z = size === next; n = size < next; pc += 6 }
    else if (op === 0x48e7) { expect(next).toBe(0xfffe); kept.push(d.slice()); pc += 4 }
    else if (op === 0x4cdf) { expect(next).toBe(0x7fff); d.splice(0, 5, ...kept.pop()!); pc += 4 }
    else if (op === 0x526a && next === 0x24) { size++; pc += 4 }
    else if (op === 0x536a && next === 0x24) { size--; pc += 4 }
    else if (op === 0x387c) { expect(next).toBe(0xcf14); pc += 4 }
    else if (op === 0x4eb9) {
      const to = r32(pc + 2)
      if (to === 0x15832) {
        // movea.w #PlList,a4: SetPlList, for one skater more.
        expect([hex(rom, to, 4), size]).toEqual(['387ccf14', tmap + 1])
        d.splice(0, 5, 0x1234, 0x1234, 0x1234, 0x1234, 0x1234)
      } else {
        expect([to, hex(rom, to, 4)]).toEqual([0x129d2, '48e7f0f0'])
        released = d[0] / 2
        expect(state(d[0])).toBe(0)
        size++
      }
      pc += 6
    }
    else if (op === 0x6100) {
      // Is a skater owed? (fightsfourbox.test.ts runs it.)
      expect(hex(rom, pc + 2 + next, 6)).toBe('48e770007206')
      z = size < 6 - Math.min(2, [...words.values()].filter((w) => w < 0x4000 && (w & 0x7ff) !== 0).length)
      pc += 4
    }
    else if (op === 0x4e71) pc += 2
    else if (op >> 8 === 0x78) { d[4] = op & 0xff; pc += 2 }
    else if (op >> 8 === 0x70) { d[0] = op & 0xff; pc += 2 }
    else if (op === 0x4a34) { expect(next).toBe(0x4006); z = list[d[4]][1] === 0; pc += 4 }
    else if (op === 0x1034) { expect(next).toBe(0x4000); d[0] = list[d[4]][0]; z = d[0] === 0; pc += 4 }
    else if (op === 0x5340) { d[0]--; pc += 2 }
    // Who a line change is bringing on: a3 the team's objects (tmsort), $80 each, newpnum at $61.
    else if (op === 0x366a) { expect(next).toBe(0x22); object = 0; pc += 4 }
    else if (op === 0x7605) { d[3] = 5; pc += 2 }
    else if (op === 0xb02b) { expect([next, object < 6]).toEqual([0x61, true]); z = d[0] === (coming[object] ?? 0xff); pc += 4 }
    else if (op === 0x47eb) { expect(next).toBe(0x80); object++; pc += 4 }
    else if (op === 0x57cb) { if (!z) d[3]--; pc += !z && d[3] >= 0 ? 2 + s16(next) : 4 }
    else if (op === 0xd040) { d[0] *= 2; pc += 2 }
    else if (op === 0x5441) { d[1] = (d[1] + 2) & 0xffff; flags(d[1]); pc += 2 }
    else if (op === 0x4272 && next === 0x66) { words.set(d[0], 0); pc += 4 }
    else if (op === 0x51cc) { d[4]--; pc += d[4] >= 0 ? 2 + s16(next) : 4 }
    else if (op >> 12 === 6) {
      const kind = (op >> 8) & 15
      expect([0, 6, 7, 12]).toContain(kind)
      pc += 2 + ((kind === 0 ? true : kind === 6 ? !z : kind === 7 ? z : !n) ? s8(op & 0xff) : 0)
    } else if (op === 0x4e75) {
      expect([kept.length, d[0]]).toEqual([0, 14])
      return { released, words, tmap: size }
    } else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}

describe.skipIf(!has('NHL94.bin'))('NHL 94 Genesis: fights 4 on 4', () => {
  const sites = (b: Uint8Array) => [hex(b, 0x1228c, 14), hex(b, 0x123fa, 10), hex(b, 0x12900, 6)]
  it('goes in with fighting, stays at any length of fight, and comes out', () => {
    const rom = open('NHL94.bin')
    const fights = reopen(applyHacks(rom, { ...NO_HACKS, fighting: 'on' }))
    const on = reopen(applyHacks(fights, { ...NO_HACKS, fighting: 'on', fightsFour: true }))
    expect(detectHacks(on.bytes)).toEqual({ choices: { ...NO_HACKS, fighting: 'on', fightsFour: true }, unknown: [] })
    expect(sites(on.bytes)).toEqual(['72dad2005701600608f80005c2f6', '343c07ffc4720066670a', '7450c4320066'])
    expect(hex(on.bytes, 0x12984, 4)).toBe('60000006')
    const short = { ...on, settings: { ...on.settings, rules: on.settings.rules.map((rule) => (rule.text.startsWith('Fighting') ? { ...rule, penaltyMinutes: 2 } : rule)) } }
    expect(sites(buildRom(short))).toEqual(sites(on.bytes))
    expectSameBytes(buildRom(applyHacks(on, { ...NO_HACKS, fighting: 'on' })), buildRom(fights))
    // Out with fighting, and nothing without it.
    expectSameBytes(buildRom(applyHacks(on, { ...NO_HACKS, fightsFour: true })), buildRom(rom))
    expect(detectHacks(applyHacks(rom, { ...NO_HACKS, fightsFour: true }).bytes).choices.fightsFour).toBe(false)
    const off = { ...NO_HACKS, fighting: 'none' as const, fightsFour: true }
    expect(nhl94Rules(detectHacks(on.bytes).choices, off, { fighting: 'none' }).fightsFour).toBe(false)
  })

  it("a hurt fighter's substitute comes out when their time ends", () => {
    const rom = applyHacks(open('NHL94.bin'), { ...NO_HACKS, fighting: 'on', fightsFour: true }).bytes
    const out = run94(rom, 0x0fff, 4, LIST, STATES)
    expect([out.released, out.words.get(14), out.tmap]).toEqual([9, 0x1000, 5])
    // Paired (never with the option on), or the team full: only out for the game.
    for (const [word, tmap] of [[0x4fff, 4], [0x0fff, 6]]) {
      const alone = run94(rom, word, tmap, LIST, STATES)
      expect([alone.released, alone.words.get(14), alone.tmap]).toEqual([null, 0x1000, tmap])
    }
    // Players 9 and 11 wanted, one of them on the way in a line change (by each of the six): the other.
    const list: [number, number][] = [[1, 0], [3, 1], [12, 2], [6, 4], [10, 3], [0, 0]]
    for (let i = 0; i < 6; i++) {
      for (const [on, other] of [[9, 11], [11, 9]]) {
        const change = run94(rom, 0x0fff, 4, list, { ...STATES, 11: BENCH }, { [i]: on })
        expect([change.released, change.words.get(on * 2), change.tmap]).toEqual([other, BENCH, 5])
      }
    }
    // No one on the bench: one skater more from the next change.
    const none = run94(rom, 0x0fff, 4, [[1, 0], [3, 1], [4, 2], [6, 4], [0, 3], [0, 0]], STATES)
    expect([none.released, none.tmap]).toEqual([null, 5])
  })

  it('InProgress_ap counts a hurt fighter until their time has run out', () => {
    const rom = applyHacks(open('NHL94.bin'), { ...NO_HACKS, fighting: 'on', fightsFour: true }).bytes
    // move.w #$7FF,d2 / and.w tmpdst(a2,d0.w),d2 / beq.s .nap: where the bne.w it replaces went.
    const beq = 0x123fa + 8
    expect(rom[beq]).toBe(0x67)
    expect(beq + 2 + rom[beq + 1]).toBe(0x12402 + 0x0c)
  })
})

const NAME95 = ['NHL95/NHL_95.bin', 'NHL95/NHL95.bin', 'NHL95/nhl95.bin', 'NHL95/W18.bin'].find(has)
describe.skipIf(!NAME95)('NHL 95: fights 4 on 4', () => {
  it('goes in with fighting and comes out, and 5 on 5 works at any length of fight', () => {
    const rom = open(NAME95!)
    const pair = (b: Uint8Array) => hex(b, 0x893a6, 14)
    const before = detectNhl95Hacks(rom.bytes)
    expect(before.unknown).not.toContain('fightsFour')
    expect(() => applyNhl95Hacks(rom, { fightsFour: true })).toThrow(Nhl95HackError)
    const fights = reopen(applyNhl95Hacks(rom, { fighting: true }))
    expect(pair(fights.bytes)).toBe('b43c00056600000808f80005befc')
    const on = reopen(applyNhl95Hacks(fights, { fightsFour: true }))
    expect(pair(on.bytes)).toBe('72dad2005701600608f80005befc')
    expect(detectNhl95Hacks(on.bytes).choices.fightsFour).toBe(true)
    const minutes = (p: RomProject, penaltyMinutes: number) => ({ ...p, settings: { ...p.settings, rules: p.settings.rules.map((rule) => (rule.text.startsWith('Fighting') ? { ...rule, penaltyMinutes } : rule)) } })
    expect(pair(buildRom(minutes(on, 2)))).toBe(pair(on.bytes))
    const two = openRom(buildRom(minutes(fights, 2)))
    expect(pair(two.bytes)).toBe('72dad2005701640608f80005befc')
    expect(detectNhl95Hacks(two.bytes).choices.fightsFour).toBe(false)
    expect(pair(buildRom(minutes(two, 5)))).toBe(pair(fights.bytes))
    expectSameBytes(buildRom(applyNhl95Hacks(on, { fightsFour: false })), buildRom(fights))
    expectSameBytes(buildRom(applyNhl95Hacks(on, { fighting: false, fightsFour: false })), buildRom(rom))
    expect(nhl95Rules({ fighting: false })).toMatchObject({ fightsFour: false })
  })
})
