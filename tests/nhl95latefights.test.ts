import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyNhl95Hacks, detectNhl95Hacks, LATE_CHECK_CODE95, nhl95LateCheckFightsOutdated,NHL95_HACK_SECTIONS, NHL95_HACK_TITLES, NO_NHL95_HACKS, Nhl95HackError, type Instigator95 } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { nhl95Rules } from '../src/hackdraft'
import { expectSameBytes } from './samebytes'

// Late checks start fights in NHL '95, and the instigator's choices by the clock, with the fighting patch. The code runs
// in a small interpreter, where the hooks in the ROM send it.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { nhl95Roms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const roms = ['NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))

// ------------------------------------------------------------------ 68000
const s8 = (v: number) => ((v & 0xff) ^ 0x80) - 0x80
const s16 = (v: number) => ((v & 0xffff) ^ 0x8000) - 0x8000
const STACK = 0xff8000
const CALLER = 0x7ad00
const SORT = 0xffac62
const PUCK = 0xffb362
// The patch's: one fight a game's test, both fight bits and the instigator roll, the fight, and its roll's branches.
const FIGHT = { once: 0x1e03a4, bits: 0x1e054e, start: 0x1e03de, roll: 0x1e0566, minor: 0x1e0574, out: 0x1e05bc }
const RAM = { row: 0xffcc63, penalties: 0xffcc5a, gmode: 0xffbef0, sflags: 0xffbef2, shots: 0xffbef8, gmode2: 0xffbf00, sflags9: 0xffbf06, gsp: 0xffc020, table: 0xfff75c, turn: 0xfff774 }

// A stop: null to end there, or undefined to go on at the return address.
class Machine {
  memory = new Map<number, number>()
  d = [0x11111111, 0x22222222, 0x33333333, 0x44444444, 0x55555555, 0x66666666, 0x77777777, 0x88888888]
  a = [0xa0a0, 0xa1a1, 0, 0, 0xa4a4, 0xa5a5, 0xa6a6, STACK]
  stopped = 0
  constructor(
    private rom: Uint8Array,
    private stops: Record<number, (m: Machine) => null | undefined>,
  ) {}
  byte = (at: number) => ((at &= 0xffffff) < this.rom.length ? this.rom[at] : (this.memory.get(at) ?? 0))
  word = (at: number) => (this.byte(at) << 8) | this.byte(at + 1)
  long = (at: number) => ((this.word(at) << 16) | this.word(at + 2)) >>> 0
  setByte = (at: number, v: number) => void this.memory.set(at & 0xffffff, v & 0xff)
  setWord = (at: number, v: number) => (this.setByte(at, v >> 8), this.setByte(at + 1, v))
  setLong = (at: number, v: number) => (this.setWord(at, v >>> 16), this.setWord(at + 2, v))
  push = (v: number) => this.setLong((this.a[7] -= 4), v)
  pop = () => ((this.a[7] += 4), this.long(this.a[7] - 4))

  run(entry: number) {
    let pc = entry
    let [z, less, lower] = [false, false, false]
    const nz = (value: number) => ([z, less, lower] = [value === 0, value < 0, false])
    const fetch = () => ((pc += 2), this.word(pc - 2))
    const short = () => s16(fetch()) >>> 0
    const long = () => ((pc += 4), this.long(pc - 4))
    const setLow = (r: number, value: number, mask: number) => void (this.d[r] = ((this.d[r] & ~mask) | (value & mask)) >>> 0)
    const disp = (reg: number) => this.a[reg] + s16(fetch())
    for (let steps = 0; steps < 5000; steps++) {
      const stop = this.stops[pc]
      if (stop) {
        this.stopped = pc
        if (stop(this) === null) return
        pc = this.pop()
        continue
      }
      const at = pc
      const op = fetch()
      const reg = op & 7
      const high = (op >> 9) & 7
      const family = op & 0xf1f8
      if (op === 0x48e7) {
        const mask = fetch()
        const regs = Array.from({ length: 16 }, (_, i) => i).filter((i) => mask & (1 << (15 - i)))
        const values = regs.map((i) => (i < 8 ? this.d[i] : this.a[i - 8]))
        for (const value of values.reverse()) this.push(value)
      } else if (op === 0x4cdf) {
        const mask = fetch()
        for (let i = 0; i < 16; i++) if (mask & (1 << i)) (i < 8 ? this.d : this.a)[i & 7] = this.pop()
      } else if (op === 0x4a78) nz(s16(this.word(short())))
      else if (op === 0x4a38) nz(s8(this.byte(short())))
      else if (op === 0x0838 || (op & 0xfff8) === 0x0828) {
        const bit = fetch() & 7
        z = !(this.byte(op === 0x0838 ? short() : disp(reg)) & (1 << bit))
      } else if (op === 0x08b8) {
        const bit = fetch() & 7
        const address = short()
        this.setByte(address, this.byte(address) & ~(1 << bit))
      } else if (op === 0x0c78 || op === 0x0c79) {
        const value = fetch()
        const now = this.word(op === 0x0c78 ? short() : long())
        ;[z, less, lower] = [now === value, s16(now) < s16(value), now < value]
      } else if ((op & 0xfff8) === 0x0c00) {
        const value = fetch() & 0xff
        const now = this.d[reg] & 0xff
        ;[z, less, lower] = [now === value, s8(now) < s8(value), now < value]
      } else if (family === 0xb010 || family === 0xb028) z = (this.d[high] & 0xff) === this.byte(family === 0xb010 ? this.a[reg] : disp(reg))
      else if ((op & 0xfff8) === 0x4a68) nz(s16(this.word(disp(reg))))
      else if ((op & 0xfff8) === 0x4a28) nz(s8(this.byte(disp(reg))))
      else if ((op & 0xf100) === 0x7000) nz((this.d[high] = s8(op) >>> 0))
      else if (family === 0xc028 || family === 0x8028 || (op & 0xf1ff) === 0xc038) {
        const value = this.byte(family === 0xc038 ? short() : disp(reg))
        setLow(high, op & 0x4000 ? this.d[high] & value : this.d[high] | value, 0xff)
        nz(s8(this.d[high]))
      } else if ((op & 0xf1ff) === 0x1038) setLow(high, this.byte(short()), 0xff)
      else if (family === 0x1028) setLow(high, this.byte(disp(reg)), 0xff)
      else if (family === 0x1030) {
        const extension = fetch()
        setLow(high, this.byte(this.a[reg] + s16(this.d[(extension >> 12) & 7]) + s8(extension)), 0xff)
      } else if (family === 0x3010) setLow(high, this.word(this.a[reg]), 0xffff)
      else if (family === 0x3028) setLow(high, this.word(disp(reg)), 0xffff)
      else if (family === 0x9050) setLow(high, this.d[high] - this.word(this.a[reg]), 0xffff)
      else if ((op & 0xfff8) === 0x0200) setLow(reg, this.d[reg] & fetch(), 0xff)
      else if ((op & 0xf1ff) === 0x41f8) this.a[high] = short()
      else if (family === 0x2048) this.a[high] = this.a[reg]
      else if ((op & 0xf1ff) === 0x2079) this.a[high] = this.long(long())
      else if (family === 0x5048 || family === 0x5088) this.a[reg] = (this.a[reg] + (high || 8)) >>> 0
      else if (family === 0x5000) setLow(reg, this.d[reg] + (high || 8), 0xff)
      else if (family === 0xd0c0) this.a[high] = (this.a[high] + s16(this.d[reg])) >>> 0
      else if ((op & 0xfff8) === 0x51c8) {
        const displacement = s16(fetch())
        setLow(reg, this.d[reg] - 1, 0xffff)
        if ((this.d[reg] & 0xffff) !== 0xffff) pc = at + 2 + displacement
      } else if ((op & 0xfff8) === 0x11c0) this.setByte(short(), this.d[reg])
      else if (family === 0x10c0) this.setByte(this.a[high]++, this.d[reg])
      else if ((op & 0xf1ff) === 0x10bc) this.setByte(this.a[high], fetch())
      else if ((op & 0xfff8) === 0x4228) this.setByte(disp(reg), 0)
      else if (op === 0x42b8) this.setLong(short(), 0)
      else if (op === 0x4278) this.setWord(short(), 0)
      else if (op === 0x4e71) continue
      else if ((op & 0xfff8) === 0x4e90) {
        this.push(pc)
        pc = this.a[reg] & 0xffffff
      } else if (op === 0x4eb9 || op === 0x4ef9) {
        const to = long()
        if (op === 0x4eb9) this.push(pc)
        pc = to
      } else if (op === 0x4e75) pc = this.pop()
      else if ((op & 0xf000) === 0x6000) {
        const cc = (op >> 8) & 0xf
        const to = at + 2 + (op & 0xff ? s8(op) : s16(fetch()))
        const on: Record<number, boolean> = { 0: true, 1: true, 5: lower, 6: !z, 7: z, 0xe: !z && !less, 0xf: z || less }
        if (!(cc in on)) throw new Error(`condition ${cc}`)
        if (cc === 1) this.push(pc)
        if (on[cc]) pc = to
      } else throw new Error(`68000 opcode ${op.toString(16)} at ${at.toString(16)} is not in the interpreter`)
    }
    throw new Error('runs away')
  }
}

interface Player {
  at: number
  index: number
}
const player = (slot: number, index = slot % 6): Player => ({ at: SORT + slot * 0x80, index })
const HOOK = { check: 0x7ad8e, drop: 0x88c68, period: 0x9e04 }

// A stoppage in period 1 with the Fighting row On and the puck on pucknorm.
function stoppage(rom: Uint8Array) {
  let fights = 0
  const refused = { once: false }
  const target = (hook: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(hook + 2)
  const once = rom[FIGHT.once] === 0x4e ? target(FIGHT.once) : 0
  const m = new Machine(rom, {
    [HOOK.check + 8]: () => null,
    [HOOK.drop + 6]: () => null,
    [HOOK.period + 8]: () => null,
    [CALLER]: () => null,
    [FIGHT.bits]: (c) => {
      for (const r of [2, 3]) c.setByte(c.a[r] + 0x63, c.byte(c.a[r] + 0x63) | 1)
    },
    // As checkfight goes on: the fight on, the registers its own.
    [FIGHT.start]: (c) => {
      fights++
      expect([c.byte(c.a[2] + 0x63) & 1, c.byte(c.a[3] + 0x63) & 1]).toEqual([1, 1])
      c.setByte(PUCK + 0x63, c.byte(PUCK + 0x63) | 1)
      c.d.fill(0)
    },
    // One fight a game's: a player who has fought, and it drops its caller's return.
    ...(once
      ? {
          [once]: (c: Machine) => {
            if (refused.once) c.pop()
            return undefined
          },
        }
      : {}),
  })
  m.setByte(RAM.row, 1)
  m.setWord(RAM.penalties, 1)
  m.setByte(RAM.gmode, 1)
  m.setWord(PUCK + 0x36, 4)
  m.setByte(PUCK + 0x38 + 4, 1)
  for (let slot = 0; slot < 12; slot++) {
    const p = player(slot)
    m.setWord(p.at + 0x34, slot % 6 ? 1 : 0)
    m.setByte(p.at + 0x62, slot < 6 ? 0 : 0x40)
    m.setByte(p.at + 0x66, p.index)
    m.setWord(p.at, 100 * slot)
    m.setWord(p.at + 0x14, 7 * slot)
  }
  return {
    m,
    refused,
    table: () => Array.from({ length: 25 }, (_, i) => m.byte(RAM.table + i)),
    // a3 checks a2 in CCStart, called from CALLER: true when a fight starts and CCStart is left.
    check(checker: Player, hit: Player) {
      m.a[7] = STACK
      m.push(CALLER)
      m.a[3] = (0xff000000 | checker.at) >>> 0
      m.a[2] = (0xff000000 | hit.at) >>> 0
      const [d, a, before] = [[...m.d], m.a.slice(0, 7), fights]
      m.run(HOOK.check)
      const fought = fights > before
      expect(m.a.slice(0, 7)).toEqual(a)
      expect([m.stopped, m.a[7]]).toEqual(fought ? [CALLER, STACK] : [HOOK.check + 8, STACK - 4])
      // Its own three instructions when it goes on: the distance across, and the one hit's place up the ice.
      if (!fought) expect([m.d[0] & 0xffff, m.d[1] & 0xffff]).toEqual([(m.word(hit.at) - m.word(checker.at)) & 0xffff, m.word(hit.at + 0x14)])
      else expect(m.d).toEqual(d)
      expect(m.d.slice(2)).toEqual(d.slice(2))
      return fought
    },
    at(hook: number) {
      m.a[7] = STACK
      m.run(hook)
      expect(m.a[7]).toBe(STACK)
    },
  }
}

describe("late checks start fights in NHL '95", () => {
  it('is a fighting option after one fight a game, off without fighting', () => {
    expect(NO_NHL95_HACKS.lateCheckFights).toBe(false)
    expect(NHL95_HACK_TITLES.lateCheckFights).toBe('Late checks start fights')
    expect(NHL95_HACK_SECTIONS.find((section) => section.id === 'fighting')!.hacks.slice(-3)).toEqual(['fightOnce', 'lateCheckFights', 'instigator'])
    expect(nhl95Rules({ fighting: false })).toMatchObject({ lateCheckFights: false })
    expect(LATE_CHECK_CODE95.length).toBe(0x178)
  })

  it.each(roms)('goes in with fighting and comes out of %s, with the other fighting options', (name) => {
    const rom = open(name)
    const base = detectNhl95Hacks(rom.bytes)
    expect(() => applyNhl95Hacks(rom, { lateCheckFights: true })).toThrow(Nhl95HackError)
    const fights = applyNhl95Hacks(rom, { fighting: true })
    const on = applyNhl95Hacks(rom, { fighting: true, lateCheckFights: true })
    expectSameBytes(applyNhl95Hacks(fights, { lateCheckFights: true }).bytes, on.bytes)
    expect(detectNhl95Hacks(buildRom(on))).toEqual({ choices: { ...base.choices, fighting: true, lateCheckFights: true }, unknown: [] })
    expectSameBytes(applyNhl95Hacks(on, { lateCheckFights: false }).bytes, fights.bytes)
    expectSameBytes(applyNhl95Hacks(on, { fighting: false, lateCheckFights: false }).bytes, rom.bytes)
    const others = { fightMomentum: true, fightOnce: true, fightsFour: true, fightingArcade: true, fightSeconds: 120, skatersFix: true }
    const back = Object.fromEntries(Object.keys(others).map((hack) => [hack, base.choices[hack as 'fightOnce']]))
    for (const instigator of ['late', 'lateAlways', 'lateAlwaysPlay', 'always', 'never'] as Instigator95[]) {
      const all = applyNhl95Hacks(on, { ...others, instigator })
      expect(detectNhl95Hacks(buildRom(all))).toEqual({ choices: { ...base.choices, fighting: true, lateCheckFights: true, ...others, instigator }, unknown: [] })
      expectSameBytes(applyNhl95Hacks(applyNhl95Hacks(fights, { ...others, instigator }), { lateCheckFights: true }).bytes, all.bytes)
      expectSameBytes(applyNhl95Hacks(all, { ...back, instigator: 'patch' }).bytes, on.bytes)
      expectSameBytes(applyNhl95Hacks(all, { ...back, fighting: false, lateCheckFights: false, instigator: 'patch' }).bytes, rom.bytes)
    }
  })

  it.each(roms)('puts the current version in for the first, which let injured players fight, in %s', (name) => {
    const rom = open(name)
    const on = applyNhl95Hacks(rom, { fighting: true, lateCheckFights: true })
    const code = LATE_CHECK_CODE95
    const at = Buffer.from(on.bytes).indexOf(Buffer.from(code))
    expect(at).toBeGreaterThan(0)
    // The two moveq #$15,d0 of the players' test (fighting, unavailable, a penalty).
    expect([on.bytes[at + 0x56], on.bytes[at + 0x57], on.bytes[at + 0x5e], on.bytes[at + 0x5f]]).toEqual([0x70, 0x15, 0x70, 0x15])
    expect(nhl95LateCheckFightsOutdated(on.bytes)).toBe(false)
    const firstBytes = on.bytes.slice()
    firstBytes[at + 0x57] = 0x11
    firstBytes[at + 0x5f] = 0x11
    const first = { ...on, bytes: firstBytes }
    expect(detectNhl95Hacks(firstBytes)).toEqual(detectNhl95Hacks(on.bytes))
    expect(nhl95LateCheckFightsOutdated(firstBytes)).toBe(true)
    expectSameBytes(applyNhl95Hacks(first, detectNhl95Hacks(firstBytes).choices).bytes, on.bytes)
    expectSameBytes(applyNhl95Hacks(first, { lateCheckFights: false }).bytes, applyNhl95Hacks(rom, { fighting: true }).bytes)
  })

  it.each(roms)("starts a fight at the same pair's second late check, in %s", (name) => {
    const g = stoppage(applyNhl95Hacks(open(name), { fighting: true, lateCheckFights: true }).bytes)
    const [home, visitor, other] = [player(2), player(8), player(9)]
    expect(g.check(home, visitor)).toBe(false)
    expect(g.table().slice(0, 3)).toEqual([0x02, 0x42, 1])
    expect([g.check(visitor, home), g.check(home, other)]).toEqual([false, false])
    expect(g.check(home, visitor)).toBe(true)
    expect(g.table().slice(0, 9)).toEqual([0x02, 0x42, 0, 0x42, 0x02, 1, 0x02, 0x43, 1])
    // With the fight on nothing is counted.
    expect(g.check(visitor, home)).toBe(false)
    // The drop and a period's start clear it, and do what they did.
    g.m.setWord(0xffbb9a, 0x1234)
    g.m.setWord(0xffbb9c, 0x1234)
    g.at(HOOK.period)
    expect([g.table().some((b) => b), g.m.word(0xffbb9a), g.m.word(0xffbb9c), g.m.byte(RAM.gmode)]).toEqual([false, 0, 0, 1])
    g.m.setByte(PUCK + 0x63, 0)
    for (const p of [home, visitor]) g.m.setByte(p.at + 0x63, 0)
    g.check(home, visitor)
    g.at(HOOK.drop)
    expect([g.table().some((b) => b), g.m.byte(RAM.gmode)]).toEqual([false, 0])
    // In play nothing is counted.
    expect([g.check(home, visitor), g.check(home, visitor), g.table().some((b) => b)]).toEqual([false, false, false])
  })

  it.each(roms)('keeps 8 pairs, the oldest given up in turn, in %s', (name) => {
    const g = stoppage(applyNhl95Hacks(open(name), { fighting: true, lateCheckFights: true }).bytes)
    for (const checker of [1, 2]) for (const hit of [7, 8, 9, 10, 11]) expect(g.check(player(checker), player(hit))).toBe(false)
    expect(g.table()[24]).toBe(6)
    expect([g.check(player(1), player(7)), g.check(player(2), player(11))]).toEqual([false, true])
  })

  it.each(roms)('counts nothing where NHL 94 does not, in %s', (name) => {
    const rom = applyNhl95Hacks(open(name), { fighting: true, lateCheckFights: true }).bytes
    const [home, visitor] = [player(2), player(8)]
    const cases: [string, (m: Machine) => void][] = [
      ['fighting Off in the menu', (m) => m.setByte(RAM.row, 0)],
      ['the game over', (m) => m.setByte(RAM.gmode, 0x41)],
      ['a highlight', (m) => m.setByte(RAM.gmode, 0x11)],
      ['overtime', (m) => m.setWord(RAM.gsp, 3)],
      ['a shootout', (m) => m.setByte(RAM.gmode2, 1)],
      ['a penalty shot', (m) => m.setByte(RAM.shots, 4)],
      ['a penalty shot given', (m) => m.setByte(RAM.shots, 8)],
      ['the box scene', (m) => m.setByte(RAM.sflags, 0x80)],
      ['practice', (m) => m.setByte(RAM.sflags9, 0x80)],
      ['a fight on', (m) => m.setByte(PUCK + 0x63, 1)],
      ['a faceoff', (m) => m.setByte(PUCK + 0x38 + 4, 3)],
      ['a goalie checking', (m) => m.setWord(home.at + 0x34, 0)],
      ['a goalie hit', (m) => m.setWord(visitor.at + 0x34, 0)],
      ['a player gone', (m) => m.setWord(visitor.at + 0x34, 0xffff)],
      ['a checker with a penalty', (m) => m.setByte(home.at + 0x63, 0x10)],
      ['a player hit with a penalty', (m) => m.setByte(visitor.at + 0x63, 0x10)],
      // setInjuryType's bset #pf2unav: a player lying injured after the whistle (as NHL 94's, 2026-12-07).
      ['a player hit lying injured', (m) => m.setByte(visitor.at + 0x63, 0x04)],
      ['a checker going to the bench', (m) => m.setByte(home.at + 0x63, 0x04)],
    ]
    for (const [what, change] of cases) {
      const g = stoppage(rom)
      change(g.m)
      expect([what, g.check(home, visitor), g.check(home, visitor), g.table().some((b) => b)]).toEqual([what, false, false, false])
    }
    const g = stoppage(rom)
    g.m.setByte(PUCK + 0x38 + 4, 5)
    g.m.setWord(RAM.gsp, 2)
    expect([g.check(home, visitor), g.check(home, visitor)]).toEqual([false, true])
  })

  it.each(roms)('leaves the check as it was when one fight a game says no, in %s', (name) => {
    const rom = applyNhl95Hacks(open(name), { fighting: true, lateCheckFights: true, fightOnce: true }).bytes
    for (const refuse of [true, false]) {
      const g = stoppage(rom)
      g.refused.once = refuse
      expect([g.check(player(2), player(8)), g.check(player(2), player(8))]).toEqual([false, !refuse])
    }
  })

  it.each(roms)("rolls for the instigator's minor by the clock as each choice says, in %s", (name) => {
    const fights = applyNhl95Hacks(open(name), { fighting: true })
    for (const [choice, play, late] of [
      ['late', FIGHT.out, FIGHT.roll],
      ['lateAlways', FIGHT.out, FIGHT.minor],
      ['lateAlwaysPlay', FIGHT.roll, FIGHT.minor],
    ] as const) {
      const rom = applyNhl95Hacks(fights, { instigator: choice }).bytes
      for (const [clock, penalties, to] of [[0, 1, play], [1, 1, late], [0, 0, FIGHT.out], [1, 0, FIGHT.out]]) {
        const m = new Machine(rom, Object.fromEntries([FIGHT.roll, FIGHT.minor, FIGHT.out].map((at) => [at, () => null])))
        m.setByte(RAM.gmode, clock)
        m.setWord(RAM.penalties, penalties)
        m.run(0x1e055e)
        expect([choice, clock, penalties, m.stopped, m.a[7]]).toEqual([choice, clock, penalties, to, STACK])
      }
    }
  })
})
