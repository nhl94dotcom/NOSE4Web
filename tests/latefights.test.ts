import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_BITS_AT, FIGHT_EXIT_AT, FIGHT_INSTIGATOR_AT, FIGHT_ONCE_TEST_AT, FIGHT_START_AT } from '../src/core/fight'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, HACK_TITLES, hackRom, lateCheckCode, lateCheckFightsOutdated, NO_HACKS } from '../src/core/hacks'

// Late checks start fights, and no instigator penalties: two options for NHL 94 Genesis with chaos's fighting.
// nhl94.bin and CDL_Season_12.bin, one level above the repository.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))

// ------------------------------------------------------------------ 68000
// A small interpreter of the instructions the late check code uses, to run its count and its tests.

const s8 = (v: number) => ((v & 0xff) ^ 0x80) - 0x80
const s16 = (v: number) => ((v & 0xffff) ^ 0x8000) - 0x8000
const CODE = 0x380000
const ENTRY = { check: 0, drop: 0x14c, period: 0x156 }
// Where CCStart's jsr returns, and where checkcheck's bsr to CCStart does.
const BACK_TO_CCSTART = 0x13d10
const BACK_TO_CHECKCHECK = 0x13cd0
// Where one fight a game's test is, when its jsr is at checkfight's $20025E.
const ONCE_CODE = 0x1f0000
const STACK = 0xff8000
const SORT = 0xffb04a
const PUCK = 0xffb74a
const RAM = { optFight: 0xfff080, gmode: 0xffc2ea, sflags: 0xffc2ec, baPs: 0xffc2f2, gmode2: 0xffc2fa, gsp: 0xffc466, table: 0xfff064, turn: 0xfff07c }

interface Player {
  at: number
  visitor: boolean
  index: number
}
const player = (slot: number, index: number): Player => ({ at: SORT + slot * 0x80, visitor: slot >= 6, index })

class Machine {
  memory = new Map<number, number>()
  d = [0x11111111, 0x22222222, 0x33333333, 0x44444444, 0x55555555, 0x66666666, 0x77777777, 0x88888888]
  a = [0x0000a0a0, 0x0000a1a1, 0, 0, 0x0000a4a4, 0x0000a5a5, 0x0000a6a6, STACK]
  fights = 0
  constructor(
    private code: Uint8Array,
    private refuse = false,
  ) {}
  byte = (at: number) => {
    at &= 0xffffff
    return at >= CODE && at < CODE + this.code.length ? this.code[at - CODE] : (this.memory.get(at) ?? 0)
  }
  word = (at: number) => (this.byte(at) << 8) | this.byte(at + 1)
  long = (at: number) => ((this.word(at) << 16) | this.word(at + 2)) >>> 0
  setByte = (at: number, v: number) => void this.memory.set(at & 0xffffff, v & 0xff)
  setWord = (at: number, v: number) => (this.setByte(at, v >> 8), this.setByte(at + 1, v))
  setLong = (at: number, v: number) => (this.setWord(at, v >>> 16), this.setWord(at + 2, v))
  push = (v: number) => {
    this.a[7] = (this.a[7] - 4) >>> 0
    this.setLong(this.a[7], v)
  }
  pop = () => {
    const v = this.long(this.a[7])
    this.a[7] = (this.a[7] + 4) >>> 0
    return v
  }
  // movem.l (sp)+ with a mask, bit 0 = d0 ... bit 15 = a7.
  popRegs(mask: number) {
    for (let i = 0; i < 16; i++) {
      if (!(mask & (1 << i))) continue
      const v = this.long(this.a[7])
      this.a[7] = (this.a[7] + 4) >>> 0
      if (i < 8) this.d[i] = v
      else this.a[i - 8] = v
    }
  }

  // Runs from `entry` with the stack as CCStart's jsr leaves it, to where it goes back.
  run(entry: number): 'ccstart' | 'checkcheck' {
    this.push(BACK_TO_CHECKCHECK)
    this.push(BACK_TO_CCSTART)
    let pc = CODE + entry
    let [n, z, c, v] = [false, false, false, false]
    const nz = (value: number) => {
      ;[n, z, c, v] = [value < 0, value === 0, false, false]
    }
    const compare = (x: number, y: number, bits: 8 | 16) => {
      const sign = bits === 8 ? s8 : s16
      const mask = bits === 8 ? 0xff : 0xffff
      const result = sign(x - y)
      ;[n, z, c, v] = [result < 0, result === 0, (x & mask) < (y & mask), sign(x) - sign(y) !== result]
    }
    const condition = (cc: number) => {
      const conditions: Record<number, boolean> = { 0: true, 5: c, 6: !z, 7: z, 0xe: !z && n === v, 0xf: z || n !== v }
      if (!(cc in conditions)) throw new Error(`condition ${cc}`)
      return conditions[cc]
    }
    const fetch = () => {
      const w = this.word(pc)
      pc += 2
      return w
    }
    const short = () => s16(fetch()) >>> 0
    const setLow = (r: number, value: number, bits: 8 | 16) => {
      const mask = bits === 8 ? 0xff : 0xffff
      this.d[r] = ((this.d[r] & ~mask) | (value & mask)) >>> 0
    }
    for (let steps = 0; steps < 5000; steps++) {
      if (pc === BACK_TO_CCSTART) return 'ccstart'
      if (pc === BACK_TO_CHECKCHECK) return 'checkcheck'
      if (pc === FIGHT_BITS_AT) {
        // ChkFightValue from its bset: both fight bits (the instigator roll left out), back.
        for (const r of [2, 3]) this.setByte(this.a[r] + 0x63, this.byte(this.a[r] + 0x63) | 1)
        pc = this.pop()
        continue
      }
      if (pc === FIGHT_START_AT) {
        // checkfight from its fight-bit test, a3's set: the fight on (the puck's flag), then .exit.
        this.fights++
        this.setByte(PUCK + 0x63, this.byte(PUCK + 0x63) | 1)
        this.popRegs(0x0f1f)
        pc = this.pop()
        continue
      }
      if (pc === ONCE_CODE) {
        // One fight a game's test: a player who has fought drops the return and goes to .exit.
        if (this.refuse) {
          this.pop()
          this.popRegs(0x0f1f)
        } else this.a[0] = PUCK
        pc = this.pop()
        continue
      }
      if (pc < CODE || pc >= CODE + this.code.length) throw new Error(`pc ${pc.toString(16)}`)
      const at = pc
      const op = fetch()
      const reg = op & 7
      const high = (op >> 9) & 7
      if ((op & 0xf1ff) === 0x317c) {
        // move.w #imm,d16(An)
        const value = fetch()
        this.setWord(this.a[high] + s16(fetch()), value)
      } else if (op === 0x48e7) {
        // movem.l regs,-(sp): d0 is the mask's bit 15
        const mask = fetch()
        const regs = Array.from({ length: 16 }, (_, i) => i).filter((i) => mask & (1 << (15 - i)))
        const values = regs.map((i) => (i < 8 ? this.d[i] : this.a[i - 8]))
        this.a[7] = (this.a[7] - 4 * regs.length) >>> 0
        values.forEach((value, i) => this.setLong(this.a[7] + 4 * i, value))
      } else if (op === 0x4cdf) {
        this.popRegs(fetch())
      } else if (op === 0x4a78) {
        nz(s16(this.word(short())))
      } else if (op === 0x0838) {
        // btst #n,abs.w
        const bit = fetch() & 7
        z = !(this.byte(short()) & (1 << bit))
      } else if ((op & 0xfff8) === 0x0828) {
        const bit = fetch() & 7
        z = !(this.byte(this.a[reg] + s16(fetch())) & (1 << bit))
      } else if (op === 0x08b8) {
        // bclr #n,abs.w
        const bit = fetch() & 7
        const address = short()
        z = !(this.byte(address) & (1 << bit))
        this.setByte(address, this.byte(address) & ~(1 << bit))
      } else if (op === 0x0c78) {
        const value = fetch()
        compare(this.word(short()), value, 16)
      } else if (op === 0x0c79) {
        const value = fetch()
        const address = this.long(pc)
        pc += 4
        compare(this.word(address), value, 16)
      } else if ((op & 0xfff8) === 0x4a68) {
        nz(s16(this.word(this.a[reg] + s16(fetch()))))
      } else if ((op & 0xfff8) === 0x4a28) {
        nz(s8(this.byte(this.a[reg] + s16(fetch()))))
      } else if ((op & 0xf100) === 0x7000) {
        this.d[high] = s8(op) >>> 0
        nz(s8(op))
      } else if ((op & 0xf1f8) === 0xc028 || (op & 0xf1f8) === 0x8028) {
        // and.b / or.b d16(An),Dn
        const value = this.byte(this.a[reg] + s16(fetch()))
        setLow(high, (op & 0xf000) === 0xc000 ? this.d[high] & value : this.d[high] | value, 8)
        nz(s8(this.d[high]))
      } else if ((op & 0xf1f8) === 0x1028) {
        setLow(high, this.byte(this.a[reg] + s16(fetch())), 8)
        nz(s8(this.d[high]))
      } else if ((op & 0xf1f8) === 0x3028) {
        setLow(high, this.word(this.a[reg] + s16(fetch())), 16)
        nz(s16(this.d[high]))
      } else if ((op & 0xf1f8) === 0x1030) {
        // move.b d8(An,Dn.w),Dn
        const extension = fetch()
        if (extension & 0x8800) throw new Error('index')
        setLow(high, this.byte(this.a[reg] + s16(this.d[(extension >> 12) & 7]) + s8(extension)), 8)
        nz(s8(this.d[high]))
      } else if ((op & 0xf1ff) === 0x41f8) {
        this.a[high] = short()
      } else if ((op & 0xfff8) === 0x0c00) {
        compare(this.d[reg] & 0xff, fetch() & 0xff, 8)
      } else if ((op & 0xfff8) === 0x0200) {
        setLow(reg, this.d[reg] & fetch(), 8)
        nz(s8(this.d[reg]))
      } else if ((op & 0xf1f8) === 0xb010) {
        compare(this.d[high] & 0xff, this.byte(this.a[reg]), 8)
      } else if ((op & 0xf1f8) === 0xb028) {
        compare(this.d[high] & 0xff, this.byte(this.a[reg] + s16(fetch())), 8)
      } else if ((op & 0xf1f8) === 0x5048 || (op & 0xf1f8) === 0x5088) {
        // addq.w / addq.l #n,An
        this.a[reg] = (this.a[reg] + (high || 8)) >>> 0
      } else if ((op & 0xf1f8) === 0x5000) {
        setLow(reg, this.d[reg] + (high || 8), 8)
        nz(s8(this.d[reg]))
      } else if ((op & 0xfff8) === 0x51c8) {
        const displacement = s16(fetch())
        setLow(reg, this.d[reg] - 1, 16)
        if ((this.d[reg] & 0xffff) !== 0xffff) pc = at + 2 + displacement
      } else if ((op & 0xf1ff) === 0x1038) {
        setLow(high, this.byte(short()), 8)
        nz(s8(this.d[high]))
      } else if ((op & 0xf1f8) === 0xd0c0) {
        this.a[high] = (this.a[high] + s16(this.d[reg])) >>> 0
      } else if ((op & 0xfff8) === 0x11c0) {
        this.setByte(short(), this.d[reg])
      } else if ((op & 0xf1f8) === 0x10c0) {
        // move.b Dn,(An)+
        this.setByte(this.a[high], this.d[reg])
        this.a[high] = (this.a[high] + 1) >>> 0
      } else if ((op & 0xf1ff) === 0x10bc) {
        this.setByte(this.a[high], fetch())
      } else if ((op & 0xfff8) === 0x4228) {
        this.setByte(this.a[reg] + s16(fetch()), 0)
      } else if (op === 0x42b8) {
        this.setLong(short(), 0)
      } else if ((op & 0xfff8) === 0x2f08) {
        this.push(this.a[reg])
      } else if ((op & 0xf1ff) === 0x205f) {
        this.a[high] = this.pop()
      } else if ((op & 0xf1ff) === 0x2079) {
        this.a[high] = this.long(this.long(pc))
        pc += 4
      } else if ((op & 0xfff8) === 0x4e90) {
        this.push(pc)
        pc = this.a[reg]
      } else if (op === 0x4eb9 || op === 0x4ef9) {
        const to = this.long(pc)
        pc += 4
        if (op === 0x4eb9) this.push(pc)
        pc = to
      } else if (op === 0x4e75) {
        pc = this.pop()
      } else if ((op & 0xf000) === 0x6000 && (op & 0xff) !== 0) {
        const cc = (op >> 8) & 0xf
        if (cc === 1) {
          this.push(pc)
          pc = at + 2 + s8(op)
        } else if (condition(cc)) pc = at + 2 + s8(op)
      } else {
        throw new Error(`68000 opcode ${op.toString(16)} at ${(at - CODE).toString(16)} is not in the interpreter`)
      }
    }
    throw new Error('runs away')
  }
}

// A stoppage with fighting On, period 1, the puck on pucknorm; the checker a home skater, the one hit a visitor.
function stoppage(options: { once?: boolean; refuse?: boolean } = {}) {
  const m = new Machine(lateCheckCode(0xf080), options.refuse)
  m.setWord(RAM.optFight, 1)
  m.setByte(RAM.gmode, 0x01)
  m.setWord(RAM.gsp, 1)
  m.setWord(PUCK + 0x36, 4)
  m.setByte(PUCK + 0x38 + 4, 0x18)
  // checkfight's movea.l #puckx,a0, or one fight a game's jsr there.
  m.setWord(FIGHT_ONCE_TEST_AT, options.once ? 0x4eb9 : 0x207c)
  m.setLong(FIGHT_ONCE_TEST_AT + 2, options.once ? ONCE_CODE : PUCK)
  for (let slot = 0; slot < 12; slot++) {
    const p = player(slot, slot % 6)
    m.setWord(p.at + 0x34, slot === 0 || slot === 6 ? 0 : 1)
    m.setByte(p.at + 0x62, p.visitor ? 0x40 : 0)
    m.setByte(p.at + 0x66, p.index)
  }
  return m
}
// a3 checks a2: where the code goes back to, and whether a fight started.
function check(m: Machine, checker: Player, hit: Player) {
  const before = { d: [...m.d], a: [...m.a], sp: m.a[7] }
  m.a[3] = (0xff000000 | checker.at) >>> 0
  m.a[2] = (0xff000000 | hit.at) >>> 0
  const [a2, a3] = [m.a[2], m.a[3]]
  const fights = m.fights
  const back = m.run(ENTRY.check)
  // Every register kept (a2 and a3 too); the stack as CCStart or checkcheck had it.
  expect(m.d).toEqual(before.d)
  expect(m.a.slice(0, 7)).toEqual([before.a[0], before.a[1], a2, a3, ...before.a.slice(4, 7)])
  expect(m.a[7]).toBe(before.sp - (back === 'ccstart' ? 4 : 0))
  m.a[7] = before.sp
  // The two stores CCStart had.
  expect([m.word(checker.at + 0x32), m.word(hit.at + 0x32)]).toEqual([0x100, 0x100])
  m.setWord(checker.at + 0x32, 0)
  m.setWord(hit.at + 0x32, 0)
  return { back, fight: m.fights > fights }
}
const table = (m: Machine) => Array.from({ length: 25 }, (_, i) => m.byte(RAM.table + i))

describe('late checks start fights', () => {
  const home = player(2, 2)
  const visitor = player(8, 2)
  const other = player(9, 3)

  it('are fighting options after one fight a game', () => {
    expect([NO_HACKS.lateCheckFights, NO_HACKS.instigator]).toEqual([false, 'every'])
    expect([HACK_TITLES.lateCheckFights, HACK_TITLES.instigator]).toEqual(['Late checks start fights', 'Instigator penalties'])
    const hacks = GENESIS_HACK_GROUPS.find((g) => g.id === 'fighting')!.hacks
    expect(hacks.slice(-13, -3)).toEqual(['fightOnce', 'fightLimit', 'fightMisconduct', 'lateCheckFights', 'latePenalty', 'instigator', 'instigatorPims', 'instigatorMisconduct', 'fightInjuries', 'injuredFightFix'])
    expect(lateCheckCode(0xf080).length).toBe(0x160)
  })

  it('start a fight at the same pair’s second late check, and leave CCStart', () => {
    const m = stoppage()
    expect(check(m, home, visitor)).toEqual({ back: 'ccstart', fight: false })
    // Checker $02, the one hit $42 (the visitors' bit), count 1.
    expect(table(m).slice(0, 3)).toEqual([0x02, 0x42, 1])
    // The other way round, and the checker on another player: other pairs.
    expect(check(m, visitor, home)).toEqual({ back: 'ccstart', fight: false })
    expect(check(m, home, other)).toEqual({ back: 'ccstart', fight: false })
    expect(table(m).slice(0, 9)).toEqual([0x02, 0x42, 1, 0x42, 0x02, 1, 0x02, 0x43, 1])
    expect(check(m, home, visitor)).toEqual({ back: 'checkcheck', fight: true })
    expect([m.byte(home.at + 0x63), m.byte(visitor.at + 0x63)]).toEqual([1, 1])
    expect(table(m)[2]).toBe(0)
    // With the fight on, nothing more is counted.
    expect(check(m, visitor, home)).toEqual({ back: 'ccstart', fight: false })
    expect(table(m)[5]).toBe(1)
  })

  it('go by who the players are, not the slots they skate in', () => {
    const m = stoppage()
    check(m, home, visitor)
    // The same two players in other slots, after a line change: the same pair.
    const [homeAgain, visitorAgain] = [player(4, 2), player(10, 2)]
    m.setByte(homeAgain.at + 0x66, 2)
    m.setByte(visitorAgain.at + 0x66, 2)
    expect(check(m, homeAgain, visitorAgain)).toEqual({ back: 'checkcheck', fight: true })
  })

  it.each([
    ['fighting Off in the menu', (m: Machine) => m.setWord(RAM.optFight, 0)],
    ['the game over', (m: Machine) => m.setByte(RAM.gmode, 0x41)],
    ['a highlight', (m: Machine) => m.setByte(RAM.gmode, 0x11)],
    ['overtime', (m: Machine) => m.setWord(RAM.gsp, 3)],
    ['a shootout', (m: Machine) => m.setByte(RAM.gmode2, 1)],
    ['a penalty shot', (m: Machine) => m.setByte(RAM.baPs, 4)],
    ['the side-on screen', (m: Machine) => m.setByte(RAM.sflags, 0x80)],
    ['a fight on', (m: Machine) => m.setByte(PUCK + 0x63, 1)],
    ['a faceoff', (m: Machine) => m.setByte(PUCK + 0x38 + 4, 0x1b)],
    ['the faceoff line-up', (m: Machine) => m.setByte(PUCK + 0x38 + 4, 0x1c)],
    ['a goalie checking', (m: Machine) => m.setWord(home.at + 0x34, 0)],
    ['a goalie hit', (m: Machine) => m.setWord(visitor.at + 0x34, 0)],
    ['a checker with a penalty', (m: Machine) => m.setByte(home.at + 0x63, 0x10)],
    ['a player hit with a penalty', (m: Machine) => m.setByte(visitor.at + 0x63, 0x10)],
    ['a player fighting', (m: Machine) => m.setByte(visitor.at + 0x63, 0x01)],
    // setInjuryType's bset #pf2unav: a player lying injured after the whistle (a league, 2026-12-07).
    ['a player hit lying injured', (m: Machine) => m.setByte(visitor.at + 0x63, 0x04)],
    ['a checker skating to the bench', (m: Machine) => m.setByte(home.at + 0x63, 0x04)],
  ])('count nothing with %s', (_, set) => {
    const m = stoppage()
    set(m)
    expect(check(m, home, visitor)).toEqual({ back: 'ccstart', fight: false })
    expect(check(m, home, visitor)).toEqual({ back: 'ccstart', fight: false })
    expect(table(m).every((b) => b === 0)).toBe(true)
  })

  it('count while the puck is on punflip too', () => {
    const m = stoppage()
    m.setByte(PUCK + 0x38 + 4, 0x1a)
    check(m, home, visitor)
    expect(check(m, home, visitor)).toEqual({ back: 'checkcheck', fight: true })
  })

  it('keep 8 pairs, the oldest given up in turn', () => {
    const m = stoppage()
    const hits = [7, 8, 9, 10, 11].map((slot) => player(slot, slot % 6))
    const pairs = [...hits.map((h) => [home, h]), ...hits.slice(0, 4).map((h) => [player(1, 1), h])]
    for (const [a, b] of pairs) expect(check(m, a, b).fight).toBe(false)
    // The ninth replaced the first, so the first pair starts again from 1 (in the second's place, next in turn); the
    // third is still there.
    expect(table(m).slice(0, 3)).toEqual([0x01, 0x44, 1])
    expect(table(m)[24]).toBe(3)
    expect(check(m, home, hits[0]).fight).toBe(false)
    expect(table(m).slice(3, 6)).toEqual([0x02, 0x41, 1])
    expect(table(m)[24]).toBe(6)
    expect(check(m, home, hits[2]).fight).toBe(true)
  })

  it('leave the check as it was when one fight a game says no', () => {
    const m = stoppage({ once: true, refuse: true })
    check(m, home, visitor)
    expect(check(m, home, visitor)).toEqual({ back: 'ccstart', fight: false })
    expect([m.byte(home.at + 0x63), m.byte(visitor.at + 0x63)]).toEqual([0, 0])
    const allowed = stoppage({ once: true })
    check(allowed, home, visitor)
    expect(check(allowed, home, visitor)).toEqual({ back: 'checkcheck', fight: true })
  })

  it('clear the count at the drop and at the start of each period', () => {
    for (const [entry, gsp] of [
      [ENTRY.drop, 1],
      [ENTRY.period, 3],
      [ENTRY.period, 2],
    ]) {
      const m = stoppage()
      check(m, home, visitor)
      for (let i = 0; i < 28; i++) m.setByte(RAM.table + i, 0x5a)
      m.setWord(RAM.gsp, gsp)
      const sp = m.a[7]
      m.run(entry)
      m.a[7] = sp
      expect(Array.from({ length: 28 }, (_, i) => m.byte(RAM.table + i)).every((b) => b === 0)).toBe(true)
      // The drop's bclr of the clock-stopped bit.
      if (entry === ENTRY.drop) expect(m.byte(RAM.gmode)).toBe(0)
      // The next late check counts afresh.
      m.setByte(RAM.gmode, 1)
      m.setWord(RAM.gsp, 1)
      expect(check(m, home, visitor).fight).toBe(false)
    }
  })
})

describe.skipIf(roms.length === 0)('late checks start fights, and no instigator penalties, in NHL 94', () => {
  it.each(roms)('go in with fighting and come out of %s', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const choices = detectHacks(before).choices
    expect([choices.lateCheckFights, choices.instigator]).toEqual([false, 'every'])
    // CCStart's two stores, Endfaceoff's bclr #gmclock,(gmode).w, StartPer's cmpi.w #3,(gsp).w.
    expect(hex(before, 0x13d00, 22)).toBe('08380000c2ea6700000e377c01000032357c01000032')
    expect(hex(before, 0xfe40, 12)).toBe('08b80000c2ea08ab00000063')
    expect(hex(before, 0x7866, 10)).toBe('0c780003c46666000008')
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    // ChkFightValue's bset #0,$63(a2) / bset #0,$63(a3) / bne.w / tst.w (OptPen).w / beq.w / the frame counter;
    // checkfight's btst #0,$63(a3) / beq.w .exit; .exit's movem pop and rts; the fighting setting's RAM.
    expect(hex(fights, FIGHT_BITS_AT, 30)).toBe('08ea0000006308eb000000636600fc664a78d0566700fc5e303900c00008')
    expect(FIGHT_INSTIGATOR_AT).toBe(FIGHT_BITS_AT + 0x14)
    expect(hex(fights, FIGHT_START_AT, 10)).toBe('082b000000636700' + '00d0')
    expect(hex(fights, FIGHT_EXIT_AT, 6)).toBe('4cdf0f1f4e75')
    expect(hex(fights, 0x2001e0, 2)).toBe('f080')
    expect(detectHacks(fights).choices).toMatchObject({ lateCheckFights: false, instigator: 'every' })

    const late = hackRom(before, { ...choices, fighting: 'on', lateCheckFights: true })
    const code = target(late, 0x13d0a)
    expect(hex(late, 0x13d0a, 12)).toBe(`4eb9${code.toString(16).padStart(8, '0')}4e714e714e71`)
    expect(code % 2).toBe(0)
    expect(hex(late, code, 0x160)).toBe(Buffer.from(lateCheckCode(0xf080)).toString('hex'))
    expect([target(late, 0xfe40), target(late, 0x7866)]).toEqual([code + 0x14c, code + 0x156])
    expect([hex(late, 0xfe46, 6), hex(late, 0x786c, 4)]).toEqual(['08ab00000063', '66000008'])
    expect(detectHacks(late)).toEqual({ choices: { ...detectHacks(fights).choices, lateCheckFights: true }, unknown: [] })
    // The two moveq #$15,d0 of the players' test (fighting, unavailable, a penalty).
    expect([hex(late, code + 0x5a, 2), hex(late, code + 0x62, 2)]).toEqual(['7015', '7015'])
    expect(lateCheckFightsOutdated(late)).toBe(false)
    // The first version's moveq #$11 (no unavailable bit): read as on, outdated, and the current one put in.
    const first = late.slice()
    first[code + 0x5b] = 0x11
    first[code + 0x63] = 0x11
    expect(detectHacks(first)).toEqual(detectHacks(late))
    expect(lateCheckFightsOutdated(first)).toBe(true)
    expect(Buffer.from(hackRom(first, detectHacks(first).choices)).equals(Buffer.from(late))).toBe(true)
    expect(Buffer.from(hackRom(first, { ...detectHacks(first).choices, lateCheckFights: false })).equals(Buffer.from(fights))).toBe(true)

    const none = hackRom(before, { ...choices, fighting: 'on', instigator: 'never' })
    expect(hex(none, FIGHT_INSTIGATOR_AT, 4)).toBe('6000fc5e')
    expect(Buffer.compare(none.subarray(0, FIGHT_INSTIGATOR_AT), fights.subarray(0, FIGHT_INSTIGATOR_AT))).toBe(0)
    expect(Buffer.compare(none.subarray(FIGHT_INSTIGATOR_AT + 1), fights.subarray(FIGHT_INSTIGATOR_AT + 1))).toBe(0)
    expect(detectHacks(none)).toEqual({ choices: { ...detectHacks(fights).choices, instigator: 'never' }, unknown: [] })

    // Only after the whistle: tst.w (OptPen).w / beq.w become jsr / nop to code that does the tst.w, then goes back
    // to the roll only with gmode's bit 0 (the clock stopped) set, else on to rtss ($20013E, an rts).
    const lateOnly = hackRom(before, { ...choices, fighting: 'on', instigator: 'late' })
    const instigatorCode = target(lateOnly, FIGHT_INSTIGATOR_AT - 4)
    expect(hex(lateOnly, FIGHT_INSTIGATOR_AT - 4, 8)).toBe(`4eb9${instigatorCode.toString(16).padStart(8, '0')}4e71`)
    expect(hex(lateOnly, instigatorCode, 24)).toBe('4a78d056670a08380000c2ea67024e75588f4ef90020013e')
    expect(hex(lateOnly, 0x20013e, 2)).toBe('4e75')
    expect(detectHacks(lateOnly)).toEqual({ choices: { ...detectHacks(fights).choices, instigator: 'late' }, unknown: [] })

    // Always after the whistle: the same tests, but with the clock stopped it drops its return and goes on past the
    // roll, to movea.l a3,a4 / moveq #5,d0, the search for a teammate.
    const always = hackRom(before, { ...choices, fighting: 'on', instigator: 'lateAlways' })
    const alwaysCode = target(always, FIGHT_INSTIGATOR_AT - 4)
    expect(hex(always, FIGHT_INSTIGATOR_AT - 4, 8)).toBe(`4eb9${alwaysCode.toString(16).padStart(8, '0')}4e71`)
    expect(hex(always, alwaysCode, 30)).toBe('4a78d056671008380000c2ea6708588f4ef9002004f0588f4ef90020013e')
    expect(hex(always, 0x2004e2, 18)).toBe('303900c00008024000036600fc50284b7005')
    expect(detectHacks(always)).toEqual({ choices: { ...detectHacks(fights).choices, instigator: 'lateAlways' }, unknown: [] })
    // From one choice to the other is the same as from neither.
    expect(Buffer.from(hackRom(lateOnly, { ...choices, fighting: 'on', instigator: 'lateAlways' })).equals(Buffer.from(always))).toBe(true)
    expect(Buffer.from(hackRom(always, { ...choices, fighting: 'on', instigator: 'late' })).equals(Buffer.from(lateOnly))).toBe(true)
    expect(Buffer.from(hackRom(always, choices)).equals(Buffer.from(hackRom(fights, choices)))).toBe(true)

    // Always after the whistle, sometimes during play: the same, but with the clock running it returns to the roll.
    const play = hackRom(before, { ...choices, fighting: 'on', instigator: 'lateAlwaysPlay' })
    const playCode = target(play, FIGHT_INSTIGATOR_AT - 4)
    expect(hex(play, FIGHT_INSTIGATOR_AT - 4, 8)).toBe(`4eb9${playCode.toString(16).padStart(8, '0')}4e71`)
    expect(hex(play, playCode, 32)).toBe('4a78d056671008380000c2ea6710588f4ef9002004f0588f4ef90020013e4e75')
    // Each branch lands on an instruction: no penalties on the second addq.l, the clock running on the rts.
    expect([hex(play, playCode + 6 + 0x10, 2), hex(play, playCode + 14 + 0x10, 2)]).toEqual(['588f', '4e75'])
    expect(detectHacks(play)).toEqual({ choices: { ...detectHacks(fights).choices, instigator: 'lateAlwaysPlay' }, unknown: [] })
    expect(Buffer.from(hackRom(always, { ...choices, fighting: 'on', instigator: 'lateAlwaysPlay' })).equals(Buffer.from(play))).toBe(true)
    expect(Buffer.from(hackRom(play, { ...choices, fighting: 'on', instigator: 'lateAlways' })).equals(Buffer.from(always))).toBe(true)
    expect(Buffer.from(hackRom(play, choices)).equals(Buffer.from(hackRom(fights, choices)))).toBe(true)

    // Both, with the other fighting options and the menu's choice changed: all recognised.
    const all = { ...choices, fighting: 'arcade' as const, lateCheckFights: true, instigator: 'late' as const, fightOnce: true, fightMomentum: true, fightSeconds: 120 }
    const both = hackRom(late, all)
    expect(detectHacks(both)).toEqual({ choices: { ...detectHacks(hackRom(before, { ...choices, fighting: 'arcade' })).choices, ...all }, unknown: [] })
    expect(hex(both, 0x20025e, 2)).toBe('4eb9')

    // Off again: the fighting ROM as it was, byte for byte.
    for (const rom of [late, none, lateOnly, always, play, both]) expect(Buffer.from(hackRom(rom, { ...choices, fighting: 'on' })).equals(Buffer.from(fights))).toBe(true)
    expect(Buffer.from(hackRom(both, { ...choices, fighting: 'on', fightOnce: true })).equals(Buffer.from(hackRom(before, { ...choices, fighting: 'on', fightOnce: true })))).toBe(true)
    // Fighting out takes them with it.
    const out = hackRom(both, { ...choices, lateCheckFights: true, instigator: 'late' })
    expect(detectHacks(out).choices).toMatchObject({ fighting: 'none', lateCheckFights: false, instigator: 'every' })
    expect(Buffer.from(out).equals(Buffer.from(hackRom(fights, choices)))).toBe(true)
  })

  it('needs fighting: without it nothing changes', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const choices = detectHacks(before).choices
    const after = hackRom(before, { ...choices, lateCheckFights: true, instigator: 'late' })
    expect(Buffer.from(after).equals(Buffer.from(hackRom(before, choices)))).toBe(true)
    expect(detectHacks(after).choices).toMatchObject({ lateCheckFights: false, instigator: 'every' })
  })

  it('is unknown where the code at its places is not the original game’s', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const choices = detectHacks(before).choices
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    const odd = fights.slice()
    odd.set([0x4e, 0x71], 0x13d0a)
    expect(detectHacks(odd).unknown).toContain('lateCheckFights')
    const changed = fights.slice()
    changed.set([0x66, 0x00], FIGHT_INSTIGATOR_AT)
    expect(detectHacks(changed).unknown).toContain('instigator')
  })
})
