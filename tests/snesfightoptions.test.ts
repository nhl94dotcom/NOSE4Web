import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SNES_HACK_GROUPS } from '../src/core/hackgroups'
import { snesHackSheet } from '../src/core/hacksheet'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { findCodeAll, loRomOffset } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, SNES_HACKS, withSnesHackChoice, type SnesAmount, type SnesHackChoices } from '../src/core/sneshacks'

// Instigator penalties, fight injuries and B-checks with penalties off on the SNES, as on the Genesis: the original game
// with NOSE4Web's fights, and McMarkis's 2 MB and SA-1 builds with their own.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const BUILDS = ['NHL94.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'SA1_60fps_league.smc', 'nhl94snes_SA1_2026-12.sfc'].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const same = (a: RomProject, b: RomProject) => Buffer.compare(buildRom(a), buildRom(b))
const withFights = (name: string) => (name === 'NHL94.smc' ? reopen(applySnesHacks(open(name), { fighting: true })) : open(name))
const set = (p: RomProject, amounts: Partial<Record<SnesAmount, number>>) => reopen(applySnesHacks(p, {}, false, amounts))
const state = (p: RomProject) => detectSnesHacks(p.bytes)
// The bytes that differ, but for the header's checksum.
const changes = (a: RomProject, b: RomProject) => [...a.bytes.keys()].filter((i) => a.bytes[i] !== b.bytes[i] && (i < 0x7fdc || i > 0x7fdf))

describe.skipIf(!existsSync(path('NHL94.smc')))('SNES fight options', () => {
  it.each(BUILDS)('puts each fight injuries choice in and takes it out byte for byte, and goes with the other fight options, in %s', (name) => {
    const rom = withFights(name)
    const before = state(rom)
    for (const hack of ['instigator', 'fightInjuries'] as const) expect([hack, before.choices[hack], before.unknown.includes(hack), before.amounts![hack]]).toEqual([hack, false, false, 0])
    // The fight injuries; the instigator's choices each in and out: sneslatefights.test.ts.
    let last = rom
    for (const choice of [1, 2, 3]) {
      // From the one before, and from none: the same ROM.
      const on = set(rom, { fightInjuries: choice })
      last = set(last, { fightInjuries: choice })
      expect(same(on, last)).toBe(0)
      expect(state(on).amounts).toEqual({ ...before.amounts, fightInjuries: choice })
      expect(state(on).choices).toEqual({ ...before.choices, fightInjuries: true })
      expect(state(on).unknown).toEqual(before.unknown)
      expect(same(set(on, { fightInjuries: 0 }), rom)).toBe(0)
      expect(same(applySnesHacks(on, { fightInjuries: false }), rom)).toBe(0)
    }
    // Both with the fights' other options.
    const all = { fightsFour: true, fightMomentum: true, fightOnce: true, penaltyFreezeFix: true }
    const both = reopen(applySnesHacks(rom, all, false, { instigator: 1, fightInjuries: 2 }))
    expect(state(both).choices).toMatchObject({ ...all, instigator: true, fightInjuries: true })
    expect(state(both).amounts).toMatchObject({ instigator: 1, fightInjuries: 2 })
    expect(state(both).unknown).toEqual(before.unknown)
    expect(snesHackSheet(both.bytes, 'x').sections.flatMap((s) => s.items).filter((item) => /^(Instigator|Fight injuries)/.test(item.title)).map((item) => item.text)).toEqual([
      expect.stringMatching(/^Every fight/),
      expect.stringMatching(/a quarter as often/),
    ])
  })

  it.each(BUILDS)("changes the injury roll's range, or takes its branches out, in %s", (name) => {
    const rom = withFights(name)
    const roll = [1, 2].map((choice) => changes(rom, set(rom, { fightInjuries: choice })))
    expect(roll.map((list) => list.length)).toEqual([1, 1])
    const at = roll[0][0]
    expect(roll[1]).toEqual([at])
    expect(rom.bytes[at - 1]).toBe(0xa9)
    expect([rom, set(rom, { fightInjuries: 1 }), set(rom, { fightInjuries: 2 })].map((p) => p.bytes[at] | (p.bytes[at + 1] << 8))).toEqual([60, 120, 240])
    // Never: what follows goes to the branch not hurt, whatever the roll.
    const never = changes(rom, set(rom, { fightInjuries: 3 }))
    expect(never.every((i) => i > at && i < at + 24)).toBe(true)
  })

  it.each(BUILDS)('lets a B-check trip with penalties off as with them on, in %s', (name) => {
    const rom = open(name)
    const before = state(rom)
    expect([before.choices.bCheckPenaltiesOff, before.unknown.includes('bCheckPenaltiesOff')]).toEqual([false, false])
    const on = reopen(applySnesHacks(rom, { bCheckPenaltiesOff: true }))
    expect(state(on).choices).toEqual({ ...before.choices, bCheckPenaltiesOff: true })
    const [at, ...more] = changes(rom, on)
    expect(more).toEqual([])
    // lda.l OptPen / bne .1 becomes lda.l OptPen / bra .1.
    expect([rom.bytes[at - 4], rom.bytes[at], on.bytes[at]]).toEqual([0xaf, 0xd0, 0x80])
    expect(same(applySnesHacks(on, { bCheckPenaltiesOff: false }), rom)).toBe(0)
  })

  it("keeps the choices when NOSE4Web's fights change, and drops them with the fights", () => {
    const rom = open('NHL94.smc')
    expect(() => applySnesHacks(rom, {}, false, { instigator: 1 })).toThrow(/needs fighting on/)
    expect(() => applySnesHacks(rom, {}, false, { fightInjuries: 3 })).toThrow(/needs fighting on/)
    expect(state(rom).unknown).toEqual([])
    // In together with the fights, or after them.
    const together = reopen(applySnesHacks(rom, { fighting: true }, false, { instigator: 1, fightInjuries: 1 }))
    expect(state(together).amounts).toMatchObject({ instigator: 1, fightInjuries: 1, fighting: 2 })
    expect(same(together, set(withFights('NHL94.smc'), { instigator: 1, fightInjuries: 1 }))).toBe(0)
    // The fights' bonus changed: the choices stay, or change with it.
    const bonus = set(together, { fighting: 5 })
    expect(state(bonus).amounts).toMatchObject({ instigator: 1, fightInjuries: 1, fighting: 5 })
    const other = set(together, { fighting: 4, instigator: 2, fightInjuries: 0 })
    expect(state(other).amounts).toMatchObject({ instigator: 2, fightInjuries: 0, fighting: 4 })
    const out = applySnesHacks(together, { fighting: false, instigator: false, fightInjuries: false })
    expect(same(out, rom)).toBe(0)
    const wanted = withSnesHackChoice(state(together).choices, 'fighting', false)
    expect([wanted.instigator, wanted.fightInjuries]).toEqual([false, false])
    const on = { ...(Object.fromEntries(SNES_HACKS.map((hack) => [hack, false])) as SnesHackChoices), fighting: true }
    expect(withSnesHackChoice(on, 'instigator', true).fighting).toBe(true)
    expect(SNES_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks.slice(-2)).toEqual(['instigator', 'fightInjuries'])
  })
})

// The code of "in every fight" in NOSE4Web's fights, run: X and a2 have just started a fight.
const [PFLAGS, POSITION, PFTEAM, SPA, FIGHTAGG, PENBUF, OPTPEN] = [0x1283, 0x0f43, 0x1503, 0x11a3, 0x1463, 0x15de, 0x34c4]
// The shoulder checks, and the right hip check, which the patch's own test has for the right shoulder check.
const [LEFT, RIGHT, HIP] = [0xf27a, 0xf2ac, 0xf310]
interface Scene { x: number; a2: number; mem: Map<number, number> }
function runCode(rom: Uint8Array, at: number, { x: x0, a2, mem }: Scene) {
  const get = (address: number) => mem.get(address) ?? 0
  const put = (address: number, value: number) => void mem.set(address, value & 0xffff)
  put(0x91, a2)
  put(0xa5, 0x1234)
  const stack: number[] = []
  const calls: { penalty: number; player: number }[] = []
  let [pc, a, x, y, z, n, c] = [at, 0, x0, 0x77, false, false, false]
  const flags = (v: number) => ([z, n] = [(v & 0xffff) === 0, (v & 0x8000) !== 0])
  const compare = (r: number, v: number) => { c = r >= v; flags((r - v) & 0xffff) }
  for (let steps = 0; steps < 2000; steps++) {
    const op = rom[pc]
    const b = rom[pc + 1]
    const w = b | (rom[pc + 2] << 8)
    const A = (v: number, size: number) => { a = v & 0xffff; flags(a); pc += size }
    const X = (v: number, size: number) => { x = v & 0xffff; flags(x); pc += size }
    const branch = (on: boolean) => { pc += 2 + (on ? (b << 24) >> 24 : 0) }
    switch (op) {
      case 0x6b: return { x, d0: get(0xa5), calls, stack: stack.length }
      case 0xda: stack.push(x); pc += 1; break
      case 0x48: stack.push(a); pc += 1; break
      case 0x68: A(stack.pop()!, 1); break
      case 0xfa: X(stack.pop()!, 1); break
      case 0xa3: expect(b % 2).toBe(1); A(stack[stack.length - (b + 1) / 2], 2); break
      case 0xa5: A(get(b), 2); break
      case 0xaf: A(get(w), 4); break
      case 0xa9: A(w, 3); break
      case 0xbd: A(get(w + x), 3); break
      case 0xb9: A(get(w + y), 3); break
      case 0x29: A(a & w, 3); break
      case 0xaa: X(a, 1); break
      case 0xbb: X(y, 1); break
      case 0xa2: X(w, 3); break
      case 0xa6: X(get(b), 2); break
      case 0xca: X(x - 1, 1); break
      case 0xa4: y = get(b); flags(y); pc += 2; break
      case 0xbc: y = get(w + x); flags(y); pc += 3; break
      case 0x85: put(b, a); pc += 2; break
      case 0x86: put(b, x); pc += 2; break
      case 0xe6: put(b, get(b) + 1); flags(get(b)); pc += 2; break
      case 0xc6: put(b, get(b) - 1); flags(get(b)); pc += 2; break
      case 0xc9: compare(a, w); pc += 3; break
      case 0xc5: compare(a, get(b)); pc += 2; break
      case 0xe4: compare(x, get(b)); pc += 2; break
      case 0x89: z = (a & w) === 0; pc += 3; break
      case 0xf0: branch(z); break
      case 0xd0: branch(!z); break
      case 0x30: branch(n); break
      case 0x10: branch(!n); break
      case 0xb0: branch(c); break
      case 0x80: branch(true); break
      case 0x22:
        expect([w, rom[pc + 3]]).toEqual([0xb88a, 0x9e])
        calls.push({ penalty: get(0xa5), player: x })
        pc += 4
        break
      default: throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
    }
  }
  throw new Error('ran too long')
}

describe.skipIf(!existsSync(path('NHL94.smc')))("an instigator in every one of NOSE4Web's fights", () => {
  const rom = () => set(withFights('NHL94.smc'), { instigator: 1 }).bytes
  // Home 0 to $0A, visitors $0C to $16; the goalies at position 0; a fight rating each (its high byte the checks).
  const scene = (x: number, a2: number, change: Record<number, number> = {}): Scene => {
    const mem = new Map<number, number>([[OPTPEN, 1]])
    for (let i = 0; i < 0x18; i += 2) {
      mem.set(POSITION + i, (i % 12) / 2)
      mem.set(PFTEAM + i, i < 12 ? 0 : 2)
      mem.set(FIGHTAGG + i, 0x0308)
      mem.set(SPA + i, 0x1111)
    }
    for (const who of [x, a2]) mem.set(PFLAGS + who, 0x0400)
    for (const [at, value] of Object.entries(change)) mem.set(Number(at), value)
    return { x, a2, mem }
  }

  it('gives one minor to the first teammate who can take it, of the fighter who started it', () => {
    const bytes = rom()
    const [site] = findCodeAll(bytes, '22......804bf005c97af2d044')
    const code = loRomOffset(bytes[site.at + 3], bytes[site.at + 1] | (bytes[site.at + 2] << 8))
    const run = (s: Scene) => {
      const result = runCode(bytes, code, s)
      // The caller's: X, d0 and the stack.
      expect([result.x, result.d0, result.stack]).toEqual([s.x, 0x1234, 0])
      return result.calls
    }
    const minor = (player: number) => [{ penalty: 0x2e, player }]
    // No shoulder check: the more willing, X at the same rating.
    expect(run(scene(4, 0x10))).toEqual(minor(2))
    expect(run(scene(4, 0x10, { [FIGHTAGG + 0x10]: 0x000a }))).toEqual(minor(0x0e))
    expect(run(scene(0x10, 4))).toEqual(minor(0x0e))
    // A shoulder check, either way and by either: their team, however willing.
    for (const spa of [LEFT, RIGHT]) {
      expect(run(scene(4, 0x10, { [SPA + 0x10]: spa }))).toEqual(minor(0x0e))
      expect(run(scene(4, 0x10, { [SPA + 4]: spa, [FIGHTAGG + 0x10]: 0x000e }))).toEqual(minor(2))
    }
    // A hip check is no shoulder check: the more willing.
    expect(run(scene(4, 0x10, { [SPA + 0x10]: HIP }))).toEqual(minor(2))
    // Not the fighter, the goalie, one gone or one with a penalty.
    expect(run(scene(2, 0x10))).toEqual(minor(4))
    expect(run(scene(4, 0x10, { [PFLAGS + 2]: 0x4000, [POSITION + 6]: 0xffff }))).toEqual(minor(8))
    expect(run(scene(4, 0x10, Object.fromEntries([2, 6, 8, 10].map((i) => [PFLAGS + i, 0x1000]))))).toEqual([])
    // Not with one called already (the second fighter's turn), nor with penalties off.
    expect(run(scene(4, 0x10, { [PENBUF]: 0x012a, [PENBUF + 2]: 0x022e }))).toEqual([])
    expect(run(scene(4, 0x10, { [PENBUF + 0x3e]: 0x822e }))).toEqual([])
    expect(run(scene(4, 0x10, { [PENBUF]: 0x2e2a }))).toEqual(minor(2))
    expect(run(scene(4, 0x10, { [OPTPEN]: 0 }))).toEqual([])
  })

  it('goes on at the end of F_SetInst, as it does for never', () => {
    for (const [bytes, pattern, after] of [
      [rom(), '22......804bf005c97af2d044', 6],
      [set(withFights('NHL94.smc'), { instigator: 2 }).bytes, '804fa3c910f3f005c97af2d044', 2],
    ] as const) {
      const [{ at }] = findCodeAll(bytes, pattern)
      const end = at + after + bytes[at + after - 1]
      // Where the bne after the shoulder checks goes too: rts.
      expect([end, bytes[end]]).toEqual([at + 13 + bytes[at + 12], 0x60])
    }
  })
})
