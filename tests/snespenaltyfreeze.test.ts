import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { loRomOffset } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, relocatedSnesHack, SNES_HACK_TITLES, type SnesHackChoices } from '../src/core/sneshacks'

// The penalty freeze fix (Match Viewer, 2026-12-03): a goal in the step a fight starts left a void as PenBuf's last
// entry, which nothing ever cleared. On the original game, McMarkis's 2 MB build and the SA-1 builds.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const BUILDS = ['NHL94.smc', 'NHL94_Classic.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'SA1_60fps_league.smc', 'nhl94snes_SA1_2026-12.sfc'].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const same = (a: RomProject, b: RomProject) => Buffer.compare(buildRom(a), buildRom(b))
const FIX = 'penaltyFreezeFix' as const
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
// The jsl at `at`: where it goes.
const target = (rom: Uint8Array, at: number) => {
  expect(rom[at]).toBe(0x22)
  return loRomOffset(rom[at + 3], rom[at + 1] | (rom[at + 2] << 8))
}

// The few 65816 instructions the new code uses, with A, X and Y 16 bits wide; its result as the caller sees it.
function run(rom: Uint8Array, at: number, words: Map<number, number>, a = 0) {
  const get = (address: number) => words.get(address) ?? 0
  let [pc, y, z, n, c] = [at, 0, false, false, false]
  const flags = (v: number) => void ([z, n] = [(v & 0xffff) === 0, (v & 0x8000) !== 0])
  for (let steps = 0; steps < 100; steps++) {
    const op = rom[pc]
    const b = rom[pc + 1]
    const w = b | (rom[pc + 2] << 8)
    if (op === 0x6b) return { a, y, z, n }
    const load = (v: number, size: number) => { a = v & 0xffff; flags(a); pc += size }
    if (op === 0xa7) load(get(get(b)), 2)
    else if (op === 0xa5) load(get(b), 2)
    else if (op === 0xa9) load(w, 3)
    else if (op === 0xad) load(get(w), 3)
    else if (op === 0xb9) load(get(w + y), 3)
    else if (op === 0x0d) load(a | get(w), 3)
    else if (op === 0x29) load(a & w, 3)
    else if (op === 0x49) load(a ^ w, 3)
    else if (op === 0x1a) load(a + 1, 1)
    else if (op === 0xe9) { c = a >= w; load(a - w, 3) }
    else if (op === 0x38) { c = true; pc += 1 }
    else if (op === 0xc9) { c = a >= w; flags(a - w); pc += 3 }
    else if (op === 0xa8) { y = a; flags(y); pc += 1 }
    else if (op === 0xf0 || op === 0xd0 || op === 0x10 || op === 0xb0) {
      pc += 2 + ((op === 0xf0 ? z : op === 0xd0 ? !z : op === 0x10 ? !n : c) ? (b << 24) >> 24 : 0)
    } else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error('ran too long')
}

describe.skipIf(BUILDS.length === 0)('the penalty freeze fix', () => {
  it.each(BUILDS)('clears a void that is the last of the penalties, in %s', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect([before.choices[FIX], before.unknown.includes(FIX)]).toEqual([false, false])
    const on = reopen(applySnesHacks(rom, { [FIX]: true }))
    expect(detectSnesHacks(on.bytes).choices).toEqual({ ...before.choices, [FIX]: true })
    expect(detectSnesHacks(on.bytes).unknown).toEqual(before.unknown)
    expect(same(applySnesHacks(on, { [FIX]: false }), rom)).toBe(0)

    const site = relocatedSnesHack(on.bytes, FIX)![0]
    const position = site.original![2] | (site.original![3] << 8)
    expect(position === 0x0f43 || position === 0x6f43).toBe(true)
    // After it, bmi to lda #0 / sta [a0], which clears the entry.
    expect(hex(on.bytes, site.at + 4, 2)).toBe('3003')
    const code = target(on.bytes, site.at)
    const entry = (value: number, player: number, where: number) =>
      run(on.bytes, code, new Map([[0x89, 0x1234], [0x1234, value], [0xa9, player * 2], [position + player * 2, where]]))
    // A void: negative, whoever object 0 is and wherever they are.
    for (const where of [0, 3, 0xffff]) expect(entry(0x0034, 0, where).n).toBe(true)
    // A penalty already called: as before, its player on the ice (0 to 5) or gone.
    expect(entry(0x092a, 9, 4)).toMatchObject({ a: 4, y: 18, n: false })
    expect(entry(0x002a, 0, 0)).toMatchObject({ a: 0, y: 0, n: false })
    expect(entry(0x092a, 9, 0xffff)).toMatchObject({ y: 18, n: true })
  })

  // The fight check, in the builds with fights of their own and in NOSE4Web's.
  const withFights = BUILDS.filter((name) => name !== 'NHL94_Classic.smc')
  it.each(withFights)('starts no fight with the puck at a net, in %s', (name) => {
    const plain = open(name)
    const rom = name === 'NHL94.smc' ? reopen(applySnesHacks(plain, { fighting: true })) : plain
    const on = reopen(applySnesHacks(rom, { [FIX]: true }))
    const places = relocatedSnesHack(on.bytes, FIX)!
    expect(places).toHaveLength(3)
    const site = places[1]
    expect(hex(on.bytes, site.at + 4, 3)).toBe('eaead0')
    const code = target(on.bytes, site.at)
    const moved = name === 'NHL94.smc' || name === 'nhl94snes_2026.sfc' ? 0 : 0x6000
    const modes = [1, 4].map((i) => site.original![i] | (site.original![i + 1] << 8))
    // Whether the check goes on (Z), with A as it was before and the puck at x, y.
    const goesOn = (x: number, y: number, a = 0, mode = [0, 0]) =>
      run(on.bytes, code, new Map([[modes[0], mode[0]], [modes[1], mode[1]], [0x0d71 + moved, x & 0xffff], [0x0dd3 + moved, y & 0xffff]]), a).z
    for (const y of [244, 258, 268, 283, -244, -268, -283]) for (const x of [0, 31, -31]) expect(goesOn(x, y)).toBe(false)
    for (const [x, y] of [[0, 0], [0, 243], [0, -243], [0, 284], [32, 268], [-32, -268], [-81, 204]]) expect(goesOn(x, y)).toBe(true)
    // The modes as before.
    expect([goesOn(0, 0, 1), goesOn(0, 0, 0, [1, 0]), goesOn(0, 0, 0, [0, 0xffff])]).toEqual([false, false, false])
  })

  it.skipIf(!existsSync(path('NHL94.smc')))("goes with NOSE4Web's fights in either order, and with their other options", () => {
    const rom = open('NHL94.smc')
    const all: Partial<SnesHackChoices> = { fighting: true, fightsFour: true, fightMomentum: true, fightOnce: true }
    const first = reopen(applySnesHacks(reopen(applySnesHacks(rom, { [FIX]: true })), all))
    const after = reopen(applySnesHacks(reopen(applySnesHacks(rom, all)), { [FIX]: true }))
    for (const on of [first, after]) {
      const { choices, unknown } = detectSnesHacks(on.bytes)
      expect(choices).toMatchObject({ ...all, [FIX]: true })
      expect(unknown).toEqual([])
      expect(relocatedSnesHack(on.bytes, FIX)).toHaveLength(3)
      // The fights out: the fix stays, without its place in them.
      const out = reopen(applySnesHacks(on, { fighting: false, fightsFour: false, fightMomentum: false, fightOnce: false }))
      expect(detectSnesHacks(out.bytes).choices).toMatchObject({ fighting: false, [FIX]: true })
      expect(relocatedSnesHack(out.bytes, FIX)).toHaveLength(2)
      expect(same(applySnesHacks(out, { [FIX]: false }), rom)).toBe(0)
      // The fix out: the fights stay.
      expect(detectSnesHacks(applySnesHacks(on, { [FIX]: false }).bytes).choices).toMatchObject({ ...all, [FIX]: false })
    }
  })

  it('has its title', () => expect(SNES_HACK_TITLES[FIX]).toBe('Penalty freeze fix'))
})
