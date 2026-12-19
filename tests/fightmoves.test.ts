import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_CPU_PUNCH_AT, FIGHT_CPU_TEST_AT, FIGHT_GRAB_AT, FIGHT_HELD_TEST_AT, FIGHT_HIT_HIGH_AT, FIGHT_HIT_LOW_AT, FIGHT_INPUT_AT, FIGHT_INPUT_PUNCH_AT, FIGHT_KNOCKBACK_AT } from '../src/core/fight'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { detectHacks, fightChargeCode, fightChargeEarlier, fightChargeOutdated, fightGrabCode, fightGrabFirst, fightGrabOutdated, hackRom, HACK_TITLES, NO_HACKS, type HackChoices } from '../src/core/hacks'
import { Genesis } from './cpus'
import { expectSameBytes } from './samebytes'

// No knock-back, charged punch and punch out of a grab: three options for NHL 94 Genesis with chaos's fighting (77's
// request, 2026-12-16). nhl94.bin and CDL_Season_12.bin, one level above the repository.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))

const MOVES = ['fightNoKnockback', 'fightCharge', 'fightGrabPunch'] as const
const OTHERS = { fightBannerFix: true, fightInjuries: 'half' as const, instigator: 'lateAlways' as const, fightOnce: true, fightMomentum: true, lateCheckFights: true, fightLimit: 2, instigatorPims: true }

describe('fight moves, in NHL 94', () => {
  it('are off to start with, in the Fighting group', () => {
    for (const key of MOVES) expect(NO_HACKS[key]).toBe(false)
    expect([HACK_TITLES.fightNoKnockback, HACK_TITLES.fightCharge, HACK_TITLES.fightGrabPunch]).toEqual(['No knock-back', 'Charged punch', 'Punch out of a grab'])
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks
    for (const key of MOVES) expect(hacks).toContain(key)
  })
})

describe.skipIf(roms.length === 0)('fight moves, in NHL 94 ROMs', () => {
  it.each(roms)('%s: each goes in alone, all together and with the other fight options, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    const plain = detectHacks(fights).choices
    // The places, as chaos's patch has them.
    expect(hex(fights, FIGHT_KNOCKBACK_AT - 4, 10)).toBe('00044440d16b00284e75')
    expect(hex(fights, FIGHT_INPUT_AT, 8)).toBe('4a6b00446b00fff8')
    expect(hex(fights, FIGHT_CPU_TEST_AT, 10)).toBe('082b0003006266000054')
    expect(hex(fights, FIGHT_CPU_PUNCH_AT, 6)).toBe('4eb90001073a')
    expect(hex(fights, FIGHT_HIT_HIGH_AT - 6, 20)).toBe('c14b6100012208eb00010063536b00446b000044')
    expect(hex(fights, FIGHT_HIT_LOW_AT - 6, 20)).toBe('c14b610000f808eb00010063536b00446b00001a')
    expect(hex(fights, FIGHT_INPUT_PUNCH_AT - 2, 12)).toBe('321f08eb000100636600ff90')
    expect(hex(fights, FIGHT_HELD_TEST_AT, 10)).toBe('0c6b1bea005867000016')
    // chkhit's .grab, and its .ex, where the grab test goes out.
    expect(hex(fights, FIGHT_GRAB_AT, 18)).toBe('c14b08eb00010063323c1bea4eb90001073a')
    expect(hex(fights, 0x20070e, 6)).toBe('4cdf0f014e75')
    for (const key of MOVES) expect(plain[key]).toBe(false)

    for (const key of MOVES) {
      const on = hackRom(fights, { ...plain, [key]: true })
      expect(detectHacks(on)).toEqual({ choices: { ...plain, [key]: true }, unknown: [] })
      expectSameBytes(hackRom(on, plain), fights, key)
      // With fighting out, it goes too.
      expectSameBytes(hackRom(on, choices), hackRom(fights, choices), key)
      // Without fighting there is nothing to do.
      expectSameBytes(hackRom(before, { ...choices, [key]: true }), hackRom(before, choices), key)
    }
    const all: HackChoices = { ...plain, fightNoKnockback: true, fightCharge: true, fightGrabPunch: true }
    const on = hackRom(fights, all)
    expect(detectHacks(on)).toEqual({ choices: all, unknown: [] })
    expect(hex(on, FIGHT_KNOCKBACK_AT, 4)).toBe('4e714e71')
    const charge = target(on, FIGHT_INPUT_AT)
    expect(hex(on, charge, fightChargeCode.length)).toBe(Buffer.from(fightChargeCode).toString('hex'))
    expect([FIGHT_CPU_TEST_AT, FIGHT_CPU_PUNCH_AT, FIGHT_HIT_HIGH_AT, FIGHT_HIT_LOW_AT].map((at) => target(on, at) - charge)).toEqual([4, 8, 12, 12])
    expect(hex(on, FIGHT_INPUT_AT + 6, 2) + hex(on, FIGHT_HIT_HIGH_AT + 6, 4) + hex(on, FIGHT_HIT_LOW_AT + 6, 4)).toBe('4e71' + '4e714e71'.repeat(2))
    const grab = target(on, FIGHT_INPUT_PUNCH_AT)
    expect(hex(on, grab, fightGrabCode.length)).toBe(Buffer.from(fightGrabCode).toString('hex'))
    expect([FIGHT_HELD_TEST_AT, FIGHT_GRAB_AT].map((at) => target(on, at) - grab)).toEqual([4, 8])
    expect(hex(on, FIGHT_GRAB_AT + 6, 2)).toBe('4e71')
    // One by one, in either order, the same ROM; and off again, the bytes of none.
    const [a, b, c] = MOVES
    const forward = hackRom(hackRom(hackRom(fights, { ...plain, [a]: true }), { ...plain, [a]: true, [b]: true }), all)
    const backward = hackRom(hackRom(hackRom(fights, { ...plain, [c]: true }), { ...plain, [c]: true, [b]: true }), all)
    expectSameBytes(forward, on, 'forward')
    expectSameBytes(backward, on, 'backward')
    expectSameBytes(hackRom(on, plain), fights, 'all off')
    for (const key of MOVES) expect(detectHacks(hackRom(on, { ...all, [key]: false })).choices).toEqual({ ...all, [key]: false })

    // With the other fight options, put in before or after.
    const withOthers = { ...all, ...OTHERS, fighting: 'arcade' as const }
    const othersFirst = hackRom(hackRom(fights, { ...plain, ...OTHERS, fighting: 'arcade' }), withOthers)
    const movesFirst = hackRom(on, withOthers)
    expect(detectHacks(othersFirst)).toEqual({ choices: withOthers, unknown: [] })
    expectSameBytes(movesFirst, othersFirst, 'other options')
    expectSameBytes(hackRom(othersFirst, { ...plain, ...OTHERS, fighting: 'arcade' }), hackRom(fights, { ...plain, ...OTHERS, fighting: 'arcade' }), 'moves off')
    expectSameBytes(hackRom(othersFirst, choices), hackRom(before, choices), 'fighting off')
  })

  it('are unknown where the code is changed', () => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const { choices } = detectHacks(before)
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    const knock = fights.slice()
    knock[FIGHT_KNOCKBACK_AT + 1] = 0x6a
    expect(detectHacks(knock).unknown).toContain('fightNoKnockback')
    const on = hackRom(fights, { ...detectHacks(fights).choices, fightCharge: true, fightGrabPunch: true })
    const charge = on.slice()
    charge.set([0x08, 0x2b, 0x00, 0x03, 0x00, 0x62], FIGHT_CPU_TEST_AT)
    expect(detectHacks(charge).unknown).toEqual(['fightCharge'])
    const grab = on.slice()
    grab[target(on, FIGHT_INPUT_PUNCH_AT) + 20] ^= 1
    expect(detectHacks(grab).unknown).toEqual(['fightGrabPunch'])
  })
})

// ------------------------------------------------------------- in play
// chaos's own code (fightinput, chkhit) and the options' code run on tests/cpus.ts's 68000 in a ROM with fighting and
// all three on, two fighters set up in RAM as in a fight.
const SORT = 0xffb04a
const ME = SORT // a3: SCnum 0, the home team's
const THEM = SORT + 6 * 0x80 // SCnum 6
const SPA = { high: 0x1c0c, low: 0x1c3e, grab: 0x1bc8, held: 0x1bea, hitHigh: 0x1c70, hitLow: 0x1c92 }
const F = { x: 0, frame: 6, oldframe: 8, y: 0x14, xvel: 0x28, impactp: 0x2e, temp2: 0x42, temp3: 0x44, facedir: 0x54, spa: 0x58, spanum: 0x5a, spacnt: 0x5c, pflags: 0x62, pflags2: 0x63 }
const CHKHIT = 0x200696
const SFX = 0x11132
const RANDOM = 0x11086
const PLAYERACC = 0x10bc2

function fighters(rom: Uint8Array, human = true) {
  const cpu = new Genesis(rom)
  // The model reads save memory at $200000-$20FFFF; with fighting, the ROM is there while the game plays.
  cpu.save.set(rom.subarray(0x200000, 0x210000))
  cpu.a[7] = 0xfff000
  for (const [at, other, scnum] of [[ME, 6, 0], [THEM, 0, 6]] as const) {
    cpu.write(at + 0x52, scnum, 2)
    cpu.write(at + F.impactp, other, 2)
    cpu.write(at + F.temp3, 5, 2)
    cpu.write(at + F.x, at === ME ? 0 : 12, 2)
    cpu.write(at + F.facedir, at === ME ? 2 : 6, 2)
  }
  cpu.write(ME + F.pflags, human ? 8 : 0, 1)
  // The fight's x (xc1), right of both: fightinput's pull toward it has nothing to slow.
  cpu.write(0xffbf8e, 100, 2)
  return cpu
}
const word = (cpu: Genesis, at: number) => cpu.read(at, 2)
const signedWord = (cpu: Genesis, at: number) => ((cpu.read(at, 2) ^ 0x8000) - 0x8000)
const sfx = (cpu: Genesis): [number, () => void] => [SFX, () => void (cpu.a[7] += 2)]

describe.skipIf(!existsSync(path('nhl94.bin')))('fight moves in play', () => {
  const built = (moves: Partial<HackChoices>) => {
    const before = new Uint8Array(readFileSync(path('nhl94.bin')))
    const { choices } = detectHacks(before)
    return hackRom(before, { ...choices, fighting: 'on', ...moves })
  }
  // chkhit for ME punching THEM, ME's frame just changed to `frame`.
  const punch = (cpu: Genesis, frame: number) => {
    cpu.write(ME + F.frame, frame, 2)
    cpu.write(ME + F.oldframe, frame - 1, 2)
    cpu.a[3] = ME
    cpu.a[0] = THEM
    // A fall's injury roll comes out above the winner's Checking: no injury.
    cpu.run(CHKHIT, new Map([sfx(cpu), [RANDOM, () => void (cpu.d[0] = 59)]]))
  }

  it('no knock-back: the fighter hit keeps their speed; without it they are pushed back', () => {
    const off = fighters(built({}))
    punch(off, 0x355)
    // (5 + the puncher's strength) x 500, away from the puncher (the one hit faces left, facedir 6).
    expect(signedWord(off, THEM + F.xvel)).toBe((5 + 5) * 500)
    expect(word(off, THEM + F.temp3)).toBe(4)
    const on = fighters(built({ fightNoKnockback: true }))
    on.write(THEM + F.xvel, 0x123, 2)
    punch(on, 0x355)
    expect(word(on, THEM + F.xvel)).toBe(0x123)
    expect(word(on, THEM + F.temp3)).toBe(4)
    expect(word(on, THEM + F.spa)).toBe(SPA.hitHigh)
    // The crowd still reacts.
    expect(word(on, 0xffb89c)).toBe(0x50)
  })

  it('charged punch: a charged hit costs 2, a usual one 1, and both charges end', () => {
    const rom = built({ fightCharge: true })
    for (const [charge, left] of [[0x4000, 3], [0, 4]]) {
      for (const frame of [0x355, 0x356]) {
        const cpu = fighters(rom)
        cpu.write(ME + F.temp2, charge, 2)
        cpu.write(THEM + F.temp2, 0x8012, 2)
        punch(cpu, frame)
        expect(word(cpu, THEM + F.temp3), `${charge} ${frame}`).toBe(left)
        expect(word(cpu, THEM + F.spa)).toBe(frame === 0x355 ? SPA.hitHigh : SPA.hitLow)
        expect([word(cpu, ME + F.temp2), word(cpu, THEM + F.temp2)]).toEqual([0, 0])
      }
    }
    // Below 0 loses: from 1, a charged hit falls the fighter hit.
    const cpu = fighters(rom)
    cpu.write(ME + F.temp2, 0x4000, 2)
    cpu.write(THEM + F.temp3, 1, 2)
    cpu.write(0xffc3a4, 0x2600, 2) // the fight's major for ME (SCnum 0), which the loss makes the winner's
    punch(cpu, 0x355)
    expect(word(cpu, ME + F.temp3)).toBe(0xffff)
    expect(signedWord(cpu, THEM + F.temp3)).toBe(-1)
  })

  it("charged punch: C starts a charge; held, the wind-up frame stays; let go, the punch goes", () => {
    const rom = built({ fightCharge: true })
    const cpu = fighters(rom)
    const code = target(rom, FIGHT_CPU_TEST_AT)
    const input = (d1: number, d3: number) => {
      cpu.d[0] = 8
      cpu.d[1] = d1
      cpu.d[3] = d3
      cpu.a[3] = ME
      cpu.run(FIGHT_INPUT_AT, new Map([[PLAYERACC, () => {}]]))
    }
    const frame = () => {
      cpu.a[3] = ME
      cpu.a[0] = THEM
      cpu.d[7] = 1
      cpu.run(code)
    }
    input(0x20, 0x20)
    expect(word(cpu, ME + F.spa)).toBe(SPA.high)
    expect(word(cpu, ME + F.temp2)).toBe(0xa000)
    for (let i = 1; i <= 40; i++) {
      input(0, 0x20)
      frame()
      expect(word(cpu, ME + F.spanum)).toBe(0)
      expect(word(cpu, ME + F.spacnt)).toBe(6)
    }
    expect(word(cpu, ME + F.temp2)).toBe(0xa000 + 40)
    input(0, 0)
    frame()
    expect([word(cpu, ME + F.temp2), word(cpu, ME + F.spacnt)]).toEqual([0x4000, 0])
    // A held charge stays while the punch goes on, and ends with any other animation.
    frame()
    expect(word(cpu, ME + F.temp2)).toBe(0x4000)
    cpu.write(ME + F.spa, SPA.hitLow, 2)
    frame()
    expect(word(cpu, ME + F.temp2)).toBe(0)

    // Let go before 30 frames: the usual punch.
    cpu.write(ME + F.spa, 0, 2)
    cpu.write(ME + F.pflags2, 0, 1)
    input(0x20, 0x20)
    for (let i = 0; i < 28; i++) {
      input(0, 0x20)
      frame()
    }
    // The frame C is let go is the 29th.
    input(0, 0)
    frame()
    expect([word(cpu, ME + F.temp2), word(cpu, ME + F.spacnt)]).toEqual([0, 0])

    // Hit while winding up: the charge ends (only that C is held stays), and a new one starts when the flinch does.
    cpu.write(ME + F.spa, 0, 2)
    cpu.write(ME + F.pflags2, 0, 1)
    input(0x20, 0x20)
    frame()
    cpu.write(ME + F.spa, SPA.hitHigh, 2)
    input(0, 0x20)
    frame()
    expect(word(cpu, ME + F.temp2)).toBe(0x2000)
    input(0, 0)
    expect(word(cpu, ME + F.temp2)).toBe(0)

    // Held for 2 seconds, it goes by itself, charged.
    cpu.write(ME + F.spa, 0, 2)
    cpu.write(ME + F.pflags2, 0, 1)
    input(0x20, 0x20)
    for (let i = 0; i < 119; i++) {
      input(0, 0x20)
      frame()
    }
    expect(word(cpu, ME + F.spacnt)).toBe(6)
    input(0, 0x20)
    frame()
    expect([word(cpu, ME + F.temp2), word(cpu, ME + F.spacnt)]).toEqual([0x4000, 0])
    // C still held after that does not start another: it takes a new press.
    cpu.write(ME + F.spa, 0, 2)
    cpu.write(ME + F.pflags2, 0, 1)
    input(0, 0x20)
    expect([word(cpu, ME + F.spa), word(cpu, ME + F.temp2) & 0xa000]).toEqual([0, 0])

    // No new C, or a punch already going: no charge.
    const other = fighters(rom)
    other.d[0] = 8
    other.d[1] = 0x10
    other.d[3] = 0x30
    other.a[3] = ME
    other.run(FIGHT_INPUT_AT, new Map([[PLAYERACC, () => {}]]))
    expect([word(other, ME + F.spa), word(other, ME + F.temp2)]).toEqual([SPA.low, 0])
    // A fighter whose fight is over: fightinput leaves at once, as before.
    const over = fighters(rom)
    over.write(ME + F.temp3, 0xffff, 2)
    over.d[1] = 0x20
    over.a[3] = ME
    over.run(FIGHT_INPUT_AT, new Map([[PLAYERACC, () => {}]]))
    expect([word(over, ME + F.spa), word(over, ME + F.temp2)]).toEqual([0, 0])
  })

  it('charged punch: a tap of C lands on the same frame as the usual punch; held longer, right after C is let go', () => {
    // Whole updates of ME: updateanim, then fightinput, then assfight, d7 frames each. C is pressed at update 0 and let go
    // at update `release`: the update where the hit frame (SPAnum 4) comes.
    const UPDATEANIM = 0xaee4
    const lands = (rom: Uint8Array, charge: boolean, release: number, d7: number) => {
      const cpu = fighters(rom)
      const step = (start: number) => {
        cpu.a[3] = ME
        cpu.a[0] = THEM
        cpu.d[7] = d7
        cpu.run(start, new Map([[PLAYERACC, () => {}]]))
      }
      for (let update = 0; update < 60; update++) {
        step(UPDATEANIM)
        if (word(cpu, ME + F.spanum) === 4) return update
        cpu.d[0] = 8
        cpu.d[1] = update === 0 ? 0x20 : 0
        cpu.d[3] = update < release ? 0x20 : 0
        step(FIGHT_INPUT_AT)
        if (charge) step(target(rom, FIGHT_CPU_TEST_AT))
      }
      return -1
    }
    const usual = built({})
    const on = built({ fightCharge: true })
    expect(hex(on, UPDATEANIM, 6)).toBe('4a6b00586600')
    for (const d7 of [1, 2, 3]) {
      const punchAt = lands(usual, false, 1, d7)
      for (let release = 1; release < 20; release++) expect(lands(on, true, release, d7), `${d7} ${release}`).toBe(Math.max(punchAt, release + 1))
    }
    expect(lands(usual, false, 1, 1)).toBe(8)
  })

  it('charged punch: C pressed during another animation and held starts the wind-up when it ends', () => {
    // Whole updates of ME, d7 = 1: updateanim, fightinput, assfight. ME starts `before`; C is pressed at update `press`
    // and held until `release`. The updates where ME's high punch starts, where its hit frame comes, and the charge then.
    const rom = built({ fightCharge: true })
    const run = (before: number, press: number, release: number, heldBefore = false) => {
      const cpu = fighters(rom)
      cpu.write(ME + F.spa, before, 2)
      cpu.write(ME + F.spacnt, 0xffff, 2)
      cpu.write(ME + F.pflags2, 2, 1)
      let start = -1
      for (let update = 0; update < 200; update++) {
        const step = (at: number) => {
          cpu.a[3] = ME
          cpu.a[0] = THEM
          cpu.d[7] = 1
          cpu.run(at, new Map([[PLAYERACC, () => {}]]))
        }
        step(0xaee4)
        if (start >= 0 && word(cpu, ME + F.spanum) === 4) return { start, hit: update, charge: word(cpu, ME + F.temp2) & 0xc000 }
        cpu.d[0] = 8
        cpu.d[1] = update === press && !heldBefore ? 0x20 : 0
        cpu.d[3] = update >= press && update < release ? 0x20 : 0
        step(FIGHT_INPUT_AT)
        step(target(rom, FIGHT_CPU_TEST_AT))
        if (start < 0 && word(cpu, ME + F.spa) === SPA.high) start = update
      }
      return null
    }
    for (const before of [SPA.low, SPA.hitHigh, SPA.hitLow, SPA.held]) {
      // Free again at `free`: a press there starts at once, and one just before does too, held.
      const free = [...Array(80).keys()].find((press) => run(before, press, press + 1)?.start === press)!
      expect(free).toBeGreaterThan(15)
      for (const press of [1, 10, free - 1, free]) {
        const at = `${before.toString(16)} ${press}`
        // Held 40 frames from there: charged. 5 frames: the usual punch, on its usual frame after the start.
        expect(run(before, press, free + 40), at).toEqual({ start: free, hit: free + 41, charge: 0x4000 })
        expect(run(before, press, free + 5), at).toEqual({ start: free, hit: free + 8, charge: 0 })
      }
      // Let go before the animation ends, or held from before the fight: nothing.
      expect(run(before, 1, free)).toBeNull()
      expect(run(before, 0, 200, true)).toBeNull()
      // The time held during the other animation does not count to the charge.
      expect(run(before, 1, free + 20)!.charge).toBe(0)
    }
  })

  it('charged punch: the earlier versions read as on, and are replaced when the hacks are applied', () => {
    const on = built({ fightCharge: true })
    const { choices } = detectHacks(on)
    const base = target(on, FIGHT_INPUT_AT)
    const plain = built({})
    expect([on, plain].map(fightChargeOutdated)).toEqual([false, false])
    for (const code of fightChargeEarlier) {
      const was = on.slice()
      was.fill(0xff, base, base + fightChargeCode.length)
      was.set(code, base)
      // Each version's own entries: the same offsets.
      expect(detectHacks(was)).toEqual({ choices, unknown: [] })
      expect(fightChargeOutdated(was)).toBe(true)
      expectSameBytes(hackRom(was, choices), on, 'replaced')
      expectSameBytes(hackRom(was, { ...choices, fightCharge: false }), plain, 'off')
      expectSameBytes(hackRom(was, { ...choices, fightCharge: false, fighting: 'none' }), hackRom(on, { ...choices, fightCharge: false, fighting: 'none' }), 'fighting off')
    }
  })

  it('charged punch: the computer winds up 1 high punch in 4 for 30 frames', () => {
    const rom = built({ fightCharge: true })
    const code = target(rom, FIGHT_CPU_TEST_AT)
    for (const roll of [0, 1]) {
      const cpu = fighters(rom, false)
      cpu.d[1] = SPA.high
      cpu.a[3] = ME
      cpu.run(code + 4, new Map([[RANDOM, () => void (cpu.d[0] = (cpu.d[0] & 0xffff) === 4 ? roll : 99)]]))
      expect(word(cpu, ME + F.spa)).toBe(SPA.high)
      expect(word(cpu, ME + F.temp2)).toBe(roll === 0 ? 0x8000 : 0)
    }
    const low = fighters(rom, false)
    low.d[1] = SPA.low
    low.a[3] = ME
    low.run(code + 4, new Map([[RANDOM, () => void (low.d[0] = 0)]]))
    expect([word(low, ME + F.spa), word(low, ME + F.temp2)]).toEqual([SPA.low, 0])

    const cpu = fighters(rom, false)
    cpu.write(ME + F.spa, SPA.high, 2)
    cpu.write(ME + F.temp2, 0x8000, 2)
    for (let i = 1; i < 30; i++) {
      cpu.a[3] = ME
      cpu.d[7] = 1
      cpu.run(code)
      expect(word(cpu, ME + F.spacnt)).toBe(6)
    }
    cpu.run(code)
    expect([word(cpu, ME + F.temp2), word(cpu, ME + F.spacnt)]).toEqual([0x4000, 0])
  })

  it('punch out of a grab: B or C in a grab throws a punch from its hit frame; the one held is hit', () => {
    for (const [button, spa] of [[0x20, SPA.high], [0x10, SPA.low]]) {
      const cpu = fighters(built({ fightGrabPunch: true, fightCharge: true }))
      cpu.write(ME + F.spa, SPA.grab, 2)
      cpu.write(ME + F.pflags2, 2, 1)
      cpu.write(THEM + F.spa, SPA.held, 2)
      cpu.write(THEM + F.pflags2, 2, 1)
      cpu.d[0] = 8
      cpu.d[1] = button
      cpu.d[3] = button
      cpu.a[3] = ME
      cpu.run(FIGHT_INPUT_AT, new Map([[PLAYERACC, () => {}]]))
      expect([word(cpu, ME + F.spa), word(cpu, ME + F.spanum), signedWord(cpu, ME + F.spacnt) < 0, word(cpu, ME + F.temp2)]).toEqual([spa, 4, true, spa === SPA.high ? 0x2000 : 0]) // C pressed and held is kept
      punch(cpu, spa === SPA.high ? 0x355 : 0x356)
      expect(word(cpu, THEM + F.spa)).toBe(spa === SPA.high ? SPA.hitHigh : SPA.hitLow)
      expect(word(cpu, THEM + F.temp3)).toBe(4)
    }
    // Without the option, or with the other not held, the grab goes on.
    for (const [moves, held] of [[{}, SPA.held], [{ fightGrabPunch: true }, 0]] as const) {
      const cpu = fighters(built(moves))
      cpu.write(ME + F.spa, SPA.grab, 2)
      cpu.write(ME + F.pflags2, 2, 1)
      cpu.write(THEM + F.spa, held, 2)
      cpu.d[0] = 8
      cpu.d[1] = 0x20
      cpu.a[3] = ME
      cpu.run(FIGHT_INPUT_AT, new Map([[PLAYERACC, () => {}]]))
      expect(word(cpu, ME + F.spa)).toBe(SPA.grab)
    }
  })

  it('punch out of a grab: C kept down after it starts a wind-up when the punch ends; let go, nothing', () => {
    const rom = built({ fightGrabPunch: true, fightCharge: true })
    // ME in the grab, THEM held; C pressed at update 0, let go at `release`. The updates where the grab punch ends and a
    // wind-up starts, and the charge at its hit frame.
    const run = (release: number) => {
      const cpu = fighters(rom)
      cpu.write(ME + F.spa, SPA.grab, 2)
      cpu.write(ME + F.spacnt, 20, 2)
      cpu.write(ME + F.pflags2, 2, 1)
      cpu.write(THEM + F.spa, SPA.held, 2)
      let start = -1
      for (let update = 0; update < 200; update++) {
        const step = (at: number) => {
          cpu.a[3] = ME
          cpu.a[0] = THEM
          cpu.d[7] = 1
          cpu.run(at, new Map([[PLAYERACC, () => {}]]))
        }
        step(0xaee4)
        if (start >= 0 && word(cpu, ME + F.spanum) === 4) return { start, charge: word(cpu, ME + F.temp2) & 0xc000 }
        cpu.d[0] = 8
        cpu.d[1] = update === 0 ? 0x20 : 0
        cpu.d[3] = update < release ? 0x20 : 0
        step(FIGHT_INPUT_AT)
        step(target(rom, FIGHT_CPU_TEST_AT))
        if (update === 0) expect([word(cpu, ME + F.spa), word(cpu, ME + F.spanum)]).toEqual([SPA.high, 4])
        if (start < 0 && word(cpu, ME + F.temp2) & 0x8000) start = update
      }
      return null
    }
    const held = run(120)!
    expect(held.start).toBeGreaterThan(30)
    expect(held.charge).toBe(0x4000)
    expect(run(held.start + 5)).toEqual({ start: held.start, charge: 0 })
    expect(run(held.start)).toBeNull()
  })

  it('punch out of a grab: the first version reads as on, and is replaced when the hacks are applied', () => {
    const on = built({ fightGrabPunch: true })
    const { choices } = detectHacks(on)
    const base = target(on, FIGHT_INPUT_PUNCH_AT)
    const first = on.slice()
    first.fill(0xff, base, base + fightGrabCode.length)
    first.set(fightGrabFirst, base)
    expect(detectHacks(first)).toEqual({ choices, unknown: [] })
    expect([first, on, built({})].map(fightGrabOutdated)).toEqual([true, false, false])
    expectSameBytes(hackRom(first, choices), on, 'replaced')
    expectSameBytes(hackRom(first, { ...choices, fightGrabPunch: false }), built({}), 'off')
  })

  it('punch out of a grab: the one held, showing the grab frame, does not take hold in turn', () => {
    // ME's frame changes to the grab's (SPFfight+4, $353; +9 $358 the other way).
    for (const frame of [0x353, 0x358]) {
      for (const [moves, mine, held] of [
        [{}, SPA.held, true], // chaos's patch: the one held grabs back
        [{ fightGrabPunch: true }, SPA.held, false],
        [{ fightGrabPunch: true }, SPA.grab, true], // a real grab still takes hold
        [{}, SPA.grab, true],
      ] as const) {
        const cpu = fighters(built(moves))
        cpu.write(ME + F.spa, mine, 2)
        cpu.write(THEM + F.spa, SPA.grab, 2)
        const sp = cpu.a[7]
        punch(cpu, frame)
        expect(word(cpu, THEM + F.spa), `${frame} ${JSON.stringify(moves)} ${mine}`).toBe(held ? SPA.held : SPA.grab)
        expect(cpu.read(THEM + F.pflags2, 1) & 2).toBe(held ? 2 : 0)
        // chkhit's registers and stack come back as they were.
        expect([cpu.a[7], cpu.a[3], cpu.a[0]]).toEqual([sp, ME, THEM])
      }
    }
  })

  it('punch out of a grab: from 10 frames into the grab, the computer punches on a roll of 0 or 1 in 96', () => {
    const rom = built({ fightGrabPunch: true })
    const code = target(rom, FIGHT_HELD_TEST_AT)
    for (const [count, roll, spa] of [[19, 0, SPA.grab], [0xff1c, 0, SPA.grab], [18, 0, SPA.high], [3, 1, SPA.low], [18, 2, SPA.grab], [5, 95, SPA.grab]]) {
      const cpu = fighters(rom, false)
      cpu.write(ME + F.spa, SPA.grab, 2)
      cpu.write(ME + F.spacnt, count, 2)
      cpu.write(THEM + F.spa, SPA.held, 2)
      cpu.a[3] = ME
      cpu.a[0] = THEM
      let asked = -1
      cpu.run(code, new Map([[RANDOM, () => void ((asked = cpu.d[0] & 0xffff), (cpu.d[0] = roll))]]))
      expect(word(cpu, ME + F.spa), `${count} ${roll}`).toBe(spa)
      if (count <= 18) expect(asked).toBe(96)
    }
    // A person's grabber is left to the person.
    const cpu = fighters(rom, true)
    cpu.write(ME + F.spa, SPA.grab, 2)
    cpu.write(THEM + F.spa, SPA.held, 2)
    cpu.a[3] = ME
    cpu.a[0] = THEM
    cpu.run(code)
    expect(word(cpu, ME + F.spa)).toBe(SPA.grab)
  })
})
