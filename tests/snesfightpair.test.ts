import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom } from '../src/core/rom'
import { snesFightState, withoutSnesFight } from '../src/core/snesfight'
import { SNES_FIGHT_UNPAIRED } from '../src/core/snesfightdata'
import { findSnesPairing } from '../src/core/snesfightpairing'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
const decode = (text: string) => Uint8Array.from(Buffer.from(text, 'base64'))

// NOSE4Web's second version of the fights (no pairing), put in at bank $A0 with the bonus 2, as it did.
function unpaired(rom0: Uint8Array): Uint8Array {
  const rom = new Uint8Array(0x200000).fill(0xff)
  rom.set(rom0)
  const block = decode(SNES_FIGHT_UNPAIRED.block)
  rom.set(block, 0x100000)
  const mark = 0x100000 + block.length
  rom.set([0x4e, 0x34, 0x57, 0x46], mark)
  new DataView(rom.buffer).setUint32(mark + 4, rom0.length, true)
  rom[mark + 8] = rom0[0x7fd7]
  for (const c of SNES_FIGHT_UNPAIRED.changes) rom.set(decode(c.patched), c.at)
  return rom
}
const BY_TIME = { byPenalty: false, off: false }
const BY_PENALTY = { byPenalty: true, off: false }

// A player sent off: their team, roster place, penalty and seconds.
type Call = [team: 0 | 1, player: number, penalty: number, seconds: number]
const [FIGHT, FIGHT_WON, INSTIGATOR, TRIPPING] = [0x2a, 0x2c, 0x2e, 0x16]
// Has FightCoincidental at each call in turn, on a small 65816 simulator, with coinsearch's clearing of $2000 after
// each, and gives the calls that were paired. `box`: tmpdst of players already in the box.
function paired(rom: Uint8Array, calls: Call[], box: [team: 0 | 1, player: number, state: number][] = []): number[] {
  const start = findSnesPairing(rom)!.at
  const mem = new Map<number, number>()
  const read = (at: number) => (mem.get(at) ?? 0) | ((mem.get(at + 1) ?? 0) << 8)
  const write = (at: number, v: number) => void (mem.set(at, v & 0xff), mem.set(at + 1, (v >> 8) & 0xff))
  const u16 = (at: number) => rom[at] | (rom[at + 1] << 8)
  // The second part's lda tmpdst,x.
  expect(rom[start + 54]).toBe(0xbd)
  const tmpdst = u16(start + 55)
  const place = (team: number, player: number) => team * 0x34 + player * 2
  for (const [team, player, state] of box) write(tmpdst + place(team, player), state)
  for (const [team, player, penalty, seconds] of calls) {
    // The penalty at [a0], with the player's object in the high byte.
    write(0x89, 0x4000)
    write(0x4000, penalty | 0x0500)
    write(0x91, team * 2)
    write(0xad, seconds | 0x2000)
    write(tmpdst + place(team, player), seconds | 0x2000)
    let [a, x, y, z, n, c, pc] = [0x1234, 0x0a, place(team, player), false, false, false, start]
    const stack: number[] = []
    const flags = (v: number) => void ([z, n] = [(v & 0xffff) === 0, (v & 0x8000) !== 0])
    for (let steps = 0; ; steps++) {
      if (steps > 1000) throw new Error('ran too long')
      const op = rom[pc]
      const b = rom[pc + 1]
      const w = u16(pc + 1)
      if (op === 0xa5) { a = read(b); flags(a); pc += 2 }
      else if (op === 0xa7) { a = read(read(b)); flags(a); pc += 2 }
      else if (op === 0xa4) { y = read(b); flags(y); pc += 2 }
      else if (op === 0x84) { write(b, y); pc += 2 }
      else if (op === 0x86) { write(b, x); pc += 2 }
      else if (op === 0xa2) { x = w; flags(x); pc += 3 }
      else if (op === 0xa0) { y = w; flags(y); pc += 3 }
      else if (op === 0xbd) { a = read(w + x); flags(a); pc += 3 }
      else if (op === 0xb9) { a = read(w + y); flags(a); pc += 3 }
      else if (op === 0x9d) { write(w + x, a); pc += 3 }
      else if (op === 0x99) { write(w + y, a); pc += 3 }
      else if (op === 0x29) { a &= w; flags(a); pc += 3 }
      else if (op === 0x09) { a |= w; flags(a); pc += 3 }
      else if (op === 0x45) { a ^= read(b); flags(a); pc += 2 }
      else if (op === 0x89) { z = (a & w) === 0; pc += 3 }
      else if (op === 0xc9) { flags(a - w); c = a >= w; pc += 3 }
      else if (op === 0x38 || op === 0x18) { c = op === 0x38; pc += 1 }
      else if (op === 0xe9) { const v = a - w - (c ? 0 : 1); c = v >= 0; a = v & 0xffff; flags(a); pc += 3 }
      else if (op === 0x65) { const v = a + read(b) + (c ? 1 : 0); c = v > 0xffff; a = v & 0xffff; flags(a); pc += 2 }
      else if (op === 0x98) { a = y; flags(a); pc += 1 }
      else if (op === 0xaa) { x = a; flags(x); pc += 1 }
      else if (op === 0x88) { y = (y - 1) & 0xffff; flags(y); pc += 1 }
      else if (op === 0xda) { stack.push(x); pc += 1 }
      else if (op === 0xfa) { x = stack.pop()!; flags(x); pc += 1 }
      else if ([0xf0, 0xd0, 0x10, 0x30, 0xb0, 0x80].includes(op)) {
        const taken = { 0xf0: z, 0xd0: !z, 0x10: !n, 0x30: n, 0xb0: c, 0x80: true }[op]
        pc += 2 + (taken ? (b << 24) >> 24 : 0)
      } else if (op === 0x6b) {
        // What InProgress goes on with.
        expect([x, stack.length, read(0x91), read(0xad)]).toEqual([0x0a, 0, team * 2, seconds | 0x2000])
        break
      } else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
    }
    for (let i = 0; i < 52; i++) if (read(tmpdst + i * 2) < 0x8000) write(tmpdst + i * 2, read(tmpdst + i * 2) & 0xdfff)
  }
  return calls.flatMap(([team, player], i) => (read(tmpdst + place(team, player)) & 0x4000 ? [i] : []))
}

const BUILDS = ['NHL94.smc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc'].filter((name) => existsSync(path(name)))
describe.skipIf(!existsSync(path('NHL94.smc')))("SNES fights: the fighters' majors offset", () => {
  it("InProgress's lda #$1000 / trb d2 calls the pairing, at 5:00", () => {
    const rom = open('NHL94.smc')
    expect(hex(rom.bytes, 0xf3636, 10)).toBe('a5ad995218a9001014ad')
    const on = applySnesHacks(rom, { fighting: true }).bytes
    // jsl into the fight bank, nop.
    expect(on[0xf363b]).toBe(0x22)
    expect(on[0xf363e]).toBe(0xa0)
    expect(on[0xf363f]).toBe(0xea)
    // F_coin: lda #$1000 / trb d2, then FightCoincidental.
    expect(Buffer.from(on).toString('hex')).toContain('a9001014ada5adc92c21d02eda84cba23400a591f003a20000')
    expect(findSnesPairing(on)).toMatchObject(BY_TIME)
    expect(snesFightState(on)).toEqual({ kind: 'in', bank: 0xa0, bonus: 2 })
    expect(Buffer.compare(buildRom(applySnesHacks(openRom(buildRom({ ...rom, bytes: on })), { fighting: false })), buildRom(rom))).toBe(0)
  })

  it.each(BUILDS)('%s: fights of any time pair, and nothing else does', (name) => {
    const rom = open(name)
    const fighting = name === 'NHL94.smc' ? { fighting: true } : {}
    const at = (fightTime: number) => applySnesHacks(rom, fighting, false, { fightTime }).bytes
    const five = applySnesHacks(rom, fighting).bytes
    expect(paired(five, [[1, 7, FIGHT, 300], [0, 4, FIGHT_WON, 300]])).toEqual([0, 1])
    const two = at(120)
    expect(findSnesPairing(two)).toMatchObject(BY_PENALTY)
    for (const [first, second] of [[0, 1], [1, 0]] as const) {
      expect(paired(two, [[first, 0, FIGHT, 120], [second, 25, FIGHT_WON, 120]])).toEqual([0, 1])
      expect(paired(two, [[first, 25, FIGHT_WON, 120], [second, 0, FIGHT, 120]])).toEqual([0, 1])
      // The instigator's minor, called last, as long as the fights.
      expect(paired(two, [[first, 7, FIGHT, 120], [second, 4, FIGHT_WON, 120], [first, 9, INSTIGATOR, 120]])).toEqual([0, 1])
      // Two minors at one whistle: 4 on 4.
      expect(paired(two, [[first, 7, TRIPPING, 120], [second, 4, TRIPPING, 120]])).toEqual([])
      // Two of one team do not pair.
      expect(paired(two, [[first, 7, FIGHT, 120], [first, 4, FIGHT, 120]])).toEqual([])
      // Nor with a player on the ice, on the bench, out for the game, paired already or with another time.
      expect(paired(two, [[first, 7, FIGHT, 120]], [[second, 1, 0xffff], [second, 2, 0xfffe], [second, 3, 0xfffc], [second, 4, 0x4078], [second, 5, 119]])).toEqual([])
    }
    // Hurt before, with their $1000 kept.
    expect(paired(two, [[0, 7, FIGHT, 120]], [[1, 3, 0x1078]])).toEqual([0])
    // Any time the fight time can be.
    for (const seconds of [30, 45, 240, 600]) expect(paired(at(seconds), [[1, 7, FIGHT, seconds], [0, 4, FIGHT_WON, seconds]])).toEqual([0, 1])
    // Fights 4 on 4: never.
    for (const fightTime of [0, 120]) {
      const four = applySnesHacks(rom, { ...fighting, fightsFour: true }, false, { fightTime }).bytes
      expect(paired(four, [[1, 7, FIGHT, fightTime || 300], [0, 4, FIGHT_WON, fightTime || 300]])).toEqual([])
    }
  })

  it("pairs by the penalty where the fight's minutes in the ROM's penalty list are not 5 (the SNES World Cup league's 2)", () => {
    const rom = open('NHL94.smc')
    // Penaltylist's Fighting ($2A) and Fighting * ($2C) entries: the minutes, then $28.
    expect(hex(rom.bytes, 0x55dc, 2)).toBe('0528')
    expect(hex(rom.bytes, 0x55fc, 2)).toBe('0528')
    for (const minutes of [2, 3]) {
      const short = rom.bytes.slice()
      short[0x55dc] = short[0x55fc] = minutes
      expect(findSnesPairing(applySnesHacks({ ...rom, bytes: short }, { fighting: true }).bytes)).toMatchObject(BY_PENALTY)
    }
    // Any apply puts it right on a ROM that already has the fights: here one paired at 5:00.
    const at5 = applySnesHacks(rom, { fighting: true }).bytes
    at5[0x55dc] = at5[0x55fc] = 2
    const right = applySnesHacks({ ...rom, bytes: at5 }, {}).bytes
    expect(findSnesPairing(right)).toMatchObject(BY_PENALTY)
    // And one NOSE4Web paired at 2:00, by the time alone, as it did to 3 December 2026.
    const at2 = at5.slice()
    const { at } = findSnesPairing(at2)!
    at2.set([0x78, 0x20], at + 3)
    at2.set([0x78, 0x00], at + 44)
    expect(snesFightState(at2)).toEqual({ kind: 'in', bank: 0xa0, bonus: 2 })
    expect(paired(at2, [[1, 7, TRIPPING, 120], [0, 4, TRIPPING, 120]])).toEqual([0, 1])
    expect(Buffer.compare(applySnesHacks({ ...rom, bytes: at2 }, {}).bytes, right)).toBe(0)
  })

  it('follows the fight time and the penalty time', () => {
    const rom = open('NHL94.smc')
    const timed = applySnesHacks(rom, { fighting: true }, false, { fightTime: 120 })
    expect(findSnesPairing(timed.bytes)).toMatchObject(BY_PENALTY)
    expect(snesFightState(timed.bytes)).toMatchObject({ kind: 'in', bank: 0xa0 })
    expect(detectSnesHacks(timed.bytes).amounts).toMatchObject({ fightTime: 120 })
    const halved = applySnesHacks(openRom(buildRom(timed)), {}, false, { fightTime: 0, penaltyTime: 30 })
    expect(findSnesPairing(halved.bytes)).toMatchObject(BY_PENALTY)
    expect(detectSnesHacks(halved.bytes).choices.fighting).toBe(true)
    // The bonus changed: the pairing kept.
    const bonus = applySnesHacks(halved, { fighting: true }, false, { fighting: 5 })
    expect(findSnesPairing(bonus.bytes)).toMatchObject(BY_PENALTY)
    expect(snesFightState(bonus.bytes)).toMatchObject({ kind: 'in', bonus: 5 })
    // Out with the fights, and as McMarkis has it at 5:00.
    expect(Buffer.compare(buildRom(applySnesHacks(bonus, { fighting: false }, false, { penaltyTime: 60 })), buildRom(rom))).toBe(0)
    expect(findSnesPairing(applySnesHacks(bonus, {}, false, { penaltyTime: 60 }).bytes)).toMatchObject(BY_TIME)
    // Other code in its place: not NOSE4Web's fights.
    const other = timed.bytes.slice()
    other[findSnesPairing(other)!.at + 20] ^= 1
    expect(snesFightState(other)).toBeUndefined()
  })

  it('recognises the version without the pairing, takes it out, and replaces it when the fights are applied', () => {
    const rom = open('NHL94.smc')
    const old = unpaired(rom.bytes)
    expect(snesFightState(old)).toEqual({ kind: 'in', bank: 0xa0, bonus: 2, earlier: true, version: 0 })
    expect(detectSnesHacks(old).choices.fighting).toBe(true)
    expect(Buffer.compare(withoutSnesFight(old), rom.bytes)).toBe(0)
    const upgraded = applySnesHacks(openRom(buildRom({ ...rom, bytes: old })), { fighting: true }, false, { fighting: 2, fightTime: 90 })
    expect(snesFightState(upgraded.bytes)).toEqual({ kind: 'in', bank: 0xa0, bonus: 2 })
    expect(findSnesPairing(upgraded.bytes)).toMatchObject(BY_PENALTY)
  })
})
