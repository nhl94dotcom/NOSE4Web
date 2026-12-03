import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { snesFightState } from '../src/core/snesfight'
import { applySnesHacks, detectSnesHacks, type SnesHackChoices } from '../src/core/sneshacks'

const path = fileURLToPath(new URL('../../NHL94.smc', import.meta.url))
const open = () => openRom(new Uint8Array(readFileSync(path)))
const reopen = (p: RomProject) => openRom(buildRom(p))
const same = (a: RomProject, b: RomProject) => Buffer.compare(buildRom(a), buildRom(b))

// F_givepad in the fight block, and as NOSE4Web had it before 3 December 2026.
const GIVE_PAD = 0x10456a
const BEFORE = Buffer.from('a90100bc0315f0011a85b1a00000b9841cc5b1d0118ad9ec19f012da86a584b52268cb9ffa60c8c8c00a00d0e160', 'hex')
const earlier = (p: RomProject): RomProject => {
  const bytes = p.bytes.slice()
  bytes.set(BEFORE, GIVE_PAD)
  return reopen({ ...p, bytes })
}

// Runs F_givepad for player `x` on a small 65816 simulator: the pad they are given, or null.
function givePad(rom: Uint8Array, x: number, team: number, pads: number[], players: number[]): number | null {
  const words = new Map<number, number>([[0x1503 + x, team]])
  for (let i = 0; i < 24; i += 2) words.set(0x19d4 + i, 0xffff)
  pads.forEach((side, i) => words.set(0x1c84 + i * 2, side))
  players.forEach((player, i) => {
    words.set(0x19ec + i * 2, player)
    if (player < 24) words.set(0x19d4 + player, i * 2)
  })
  const get = (at: number) => words.get(at) ?? 0
  let [pc, a, y, z, n, c] = [GIVE_PAD, 0, 0, false, false, false]
  const flags = (v: number) => void ([z, n] = [(v & 0xffff) === 0, (v & 0x8000) !== 0])
  const compare = (v: number, w: number) => { flags(v - w); c = v >= w }
  for (let steps = 0; steps < 100; steps++) {
    const op = rom[pc]
    const b = rom[pc + 1]
    const w = b | (rom[pc + 2] << 8)
    if (op === 0xa9) { a = w; flags(a); pc += 3 }
    else if (op === 0xa0) { y = w; flags(y); pc += 3 }
    else if (op === 0xbd) { a = get(w + x); flags(a); pc += 3 }
    else if (op === 0xbc) { y = get(w + x); flags(y); pc += 3 }
    else if (op === 0xb9) { a = get(w + y); flags(a); pc += 3 }
    else if (op === 0xd9) { compare(a, get(w + y)); pc += 3 }
    else if (op === 0xc0) { compare(y, w); pc += 3 }
    else if (op === 0xc5) { compare(a, get(b)); pc += 2 }
    else if (op === 0x85) { words.set(b, a); pc += 2 }
    else if (op === 0x86) { words.set(b, x); pc += 2 }
    else if (op === 0x84) { words.set(b, y); pc += 2 }
    else if (op === 0x1a) { a++; flags(a); pc += 1 }
    else if (op === 0x8a) { a = x; flags(a); pc += 1 }
    else if (op === 0xc8) { y++; flags(y); pc += 1 }
    else if (op === 0xda || op === 0xfa) pc += 1
    else if (op === 0x22) {
      // AssignPadPlayer: player d0 ($A5) to pad d4 ($B5).
      expect(Buffer.from(rom.subarray(pc + 1, pc + 4)).toString('hex')).toBe('68cb9f')
      expect(get(0xa5)).toBe(x)
      return get(0xb5) / 2
    } else if (op === 0x60) return null
    else if (op === 0xf0 || op === 0xd0 || op === 0x10) pc += 2 + ((op === 0xf0 ? z : op === 0xd0 ? !z : !n) ? (b << 24) >> 24 : 0)
    else throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
  }
  throw new Error(`ran too long (${c})`)
}

describe.skipIf(!existsSync(path))("SNES fights: a fighter stays with the pad that has them (McMarkis's fix)", () => {
  it('gives a fighter nobody has to the first pad of their team, and leaves one a pad has', () => {
    const on = applySnesHacks(open(), { fighting: true })
    const now = on.bytes
    const before = earlier(on).bytes
    // Only the routine changed.
    expect([...now.keys()].filter((i) => now[i] !== before[i] && (i < 0x7fdc || i > 0x7fdf)).every((i) => i >= GIVE_PAD && i < GIVE_PAD + 46)).toBe(true)
    // One pad a team, as most games: the same as before, whoever the fighter is.
    for (const rom of [before, now]) {
      expect(givePad(rom, 4, 0, [1, 2], [4, 16])).toBe(null)
      expect(givePad(rom, 6, 0, [1, 2], [4, 16])).toBe(0)
      expect(givePad(rom, 18, 1, [1, 2], [4, 16])).toBe(1)
      // The computer's team has no pad.
      expect(givePad(rom, 18, 1, [1, 0], [4, 0xffff])).toBe(null)
    }
    // Pads 1 and 3 home, 2 and 4 away: pad 3's and pad 4's players.
    const four: [number[], number[]] = [[1, 2, 1, 2], [4, 16, 6, 18]]
    expect([givePad(before, 6, 0, ...four), givePad(before, 18, 1, ...four)]).toEqual([0, 1])
    expect([givePad(now, 6, 0, ...four), givePad(now, 18, 1, ...four)]).toEqual([null, null])
    // Both pads on one team: pad 2's player.
    expect(givePad(before, 6, 0, [1, 1], [4, 6])).toBe(0)
    expect(givePad(now, 6, 0, [1, 1], [4, 6])).toBe(null)
  })

  it('updates a ROM with the fights as they were, whatever else is in it, and takes them out', () => {
    const rom = open()
    const sets: Partial<SnesHackChoices>[] = [{}, { injuryBonus: true }, { fightMomentum: true, fightOnce: true }, { injuryBonus: true, fightMomentum: true, fightOnce: true, shootoutInjuries: true, fightTime: true }]
    for (const more of sets) {
      const now = applySnesHacks(rom, { fighting: true, ...more }, false, { fighting: 4 })
      const old = earlier(now)
      const state = detectSnesHacks(old.bytes)
      expect(state.choices).toEqual(detectSnesHacks(now.bytes).choices)
      expect(state.unknown).toEqual(detectSnesHacks(now.bytes).unknown)
      expect(state.vaultVersions).toEqual(['fighting'])
      // The page's button, and any Apply.
      for (const updated of [applySnesHacks(old, { fighting: true }, true), applySnesHacks(old, state.choices)]) {
        expect(detectSnesHacks(updated.bytes).vaultVersions).toEqual([])
        expect(detectSnesHacks(updated.bytes).amounts).toEqual(detectSnesHacks(now.bytes).amounts)
        expect(same(updated, now)).toBe(0)
      }
      const off = Object.fromEntries(['fighting', ...Object.keys(more)].map((hack) => [hack, false]))
      expect(same(applySnesHacks(old, off), rom)).toBe(0)
    }
    expect(snesFightState(earlier(applySnesHacks(rom, { fighting: true })).bytes)).toEqual({ kind: 'in', bank: 0xa0, bonus: 2, earlier: true, version: 2 })
  })
})
