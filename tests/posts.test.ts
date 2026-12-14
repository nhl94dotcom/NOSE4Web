import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NO_HACKS, POSTS_RAM, type HackChoices } from '../src/core/hacks'
import { collectBoxScore, genesisBoxSpec, readBoxScore } from '../src/core/boxscore'
import { BOX_CAPACITY } from '../src/core/boxqr'
import { buildRom, openRom } from '../src/core/rom'
import { ALL_HACKS } from './allhacks'
import { M68k } from './m68k'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { league30Rom?: string; otherRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const names = ['nhl94.bin', ...(local.league30Rom ? [local.league30Rom] : []), ...(local.otherRoms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1]
const u32 = (b: Uint8Array, o: number) => ((u16(b, o) << 16) | u16(b, o + 2)) >>> 0
const grown = (rom: ReturnType<typeof open>, length: number) => {
  const bytes = new Uint8Array(Math.max(length, rom.bytes.length)).fill(0xff)
  bytes.set(rom.bytes)
  return { ...rom, bytes }
}
// The places and the code's entries for them.
const SITES: [number, number, number][] = [
  [0x14724, 0, 8],
  [0x7746, 4, 8],
  [0xfde5e, 8, 6],
  [0xfde6c, 0xc, 8],
  [0xfdd92, 0x10, 6],
  [0xfdd9c, 0x14, 6],
]
const LASTPLAYER = 0xffbeda
const GMODE = 0xffc2ea
const GMODE2 = 0xffc2fa
const SORTCORDS = 0xffb04a
const OPTPEN = 0xffd056
const MATCHUPVIS = 0xffd59e
const VERTLINE = 0xffd5ae
const PRINTY = 0xffb02a
// A row's label in a table at `at` (its length word, then the letters).
const label = (cpu: M68k, at: number) => {
  let text = ''
  for (let i = 2; i < cpu.read(at, 2); i++) text += String.fromCharCode(cpu.read(at + i, 1))
  return text.replace(/\0/g, '').trim()
}

// The code, run with the game's routines played by the test: ChkShotStat counted, printz skipping its string, print
// and DisplayStats' row recording what they would draw and where.
function machine(rom: Uint8Array) {
  const drawn: { y: number; text: string; d6?: number }[] = []
  let shots = 0
  const cpu: M68k = new M68k(rom, {
    0x12f30: () => void shots++,
    0x11b92: (c) => {
      const back = c.read(c.a[7], 4)
      c.write(c.a[7], 4, back + c.read(back, 2))
    },
    0x11ba4: (c) => void drawn.push({ y: c.read(PRINTY, 2), text: label(c, c.a[1]) }),
    0xfde74: (c) => void drawn.push({ y: c.read(PRINTY, 2), text: label(c, c.a[1]), d6: c.d[6] & 0xffff }),
  })
  cpu.a[7] = 0xfff000
  return { cpu, drawn, shots: () => shots }
}

describe.skipIf(!existsSync(path('nhl94.bin')))('posts (Genesis)', () => {
  it('counts at the post sound, clears at StartGame, and draws Game Stats past 16 rows', () => {
    const rom = open('nhl94.bin')
    expect(detectHacks(rom.bytes).choices.posts).toBe(false)
    // DisplayStats' .row, which the code calls for a row: move.w (a1),d0 / lsr.w #1,d0 / neg.w d0.
    expect(hex(rom.bytes, 0xfde74, 6)).toBe('3011e2484440')
    const on = applyHacks(rom, { ...NO_HACKS, posts: true }).bytes
    const base = u32(on, 0x14724 + 2)
    for (const [at, entry, length] of SITES) {
      expect(u16(on, at), at.toString(16)).toBe(0x4eb9)
      expect(u32(on, at + 2)).toBe(base + entry)
      for (let o = 6; o < length; o += 2) expect(u16(on, at + o)).toBe(0x4e71)
    }
    expect(detectHacks(on)).toEqual({ choices: { ...NO_HACKS, posts: true }, unknown: [] })
    // Off: the game, byte for byte.
    expect(Buffer.compare(buildRom(applyHacks(openRom(buildRom({ ...rom, bytes: on })), NO_HACKS)), buildRom(grown(rom, on.length)))).toBe(0)

    const { cpu, shots } = machine(on)
    const w = (at: number, size: 1 | 2 | 4, value: number) => cpu.write(at, size, value)
    const posts = () => [cpu.read(POSTS_RAM.home, 2), cpu.read(POSTS_RAM.away, 2)]
    // A visitor's shot (object 8), then a home player's (object 2).
    w(SORTCORDS + 8 * 0x80 + 0x62, 1, 0x40)
    for (const [player, expected] of [[8, [0, 1]], [2, [1, 1]], [2, [2, 1]]] as const) {
      w(LASTPLAYER, 2, player)
      const sp = cpu.a[7]
      cpu.call(base)
      // The move.w #$25,-(sp) it replaced: the sound's number on the stack.
      expect(cpu.a[7]).toBe(sp - 2)
      expect(cpu.read(cpu.a[7], 2)).toBe(0x25)
      cpu.a[7] = sp
      expect(posts()).toEqual(expected)
    }
    expect(shots()).toBe(3)
    // Not after the whistle, in a highlight or a shootout, or with no player.
    w(LASTPLAYER, 2, 8)
    for (const [at, value] of [[GMODE, 0x01], [GMODE, 0x10], [GMODE2, 0x01]]) {
      w(at, 1, value)
      cpu.call(base)
      cpu.a[7] += 2
      w(at, 1, 0)
    }
    w(LASTPLAYER, 2, 0xffff)
    cpu.call(base)
    cpu.a[7] += 2
    expect(posts()).toEqual([2, 1])
    expect(shots()).toBe(7)
    // StartGame: the two clears it replaced, and the counts.
    w(0xffdea4, 4, 0x12345678)
    w(0xffdeac, 4, 0x9abcdef0)
    cpu.call(base + 4)
    expect([cpu.read(0xffdea4, 4), cpu.read(0xffdeac, 4)]).toEqual([0, 0])
    expect(posts()).toEqual([0, 0])
  })

  it('draws every row: Posts after Shots, with Give/Takeaways and Blocked Shots both', () => {
    const rom = open('nhl94.bin')
    const on = applyHacks(rom, { ...NO_HACKS, posts: true, giveaways: true, blockedShots: true }).bytes
    const base = u32(on, 0x14724 + 2)
    const { cpu, drawn } = machine(on)
    const w = (at: number, value: number) => cpu.write(at, 2, value)
    const rows = (start: number) => {
      const out: string[] = []
      for (let at = start; cpu.read(at, 2); at += cpu.read(at, 2) + 4) out.push(label(cpu, at))
      return out
    }
    // Penalties on (OptPen not 0): the 15 rows, Posts, Give/Takeaways and Blocked Shots.
    w(OPTPEN, 1)
    cpu.call(base + 8)
    const withPen = rows(cpu.a[1])
    expect(withPen.slice(0, 4)).toEqual(['Score', 'Shots', 'Posts', 'Shooting Pct'])
    expect(withPen.length).toBe(18)
    expect(withPen.slice(-2)).toEqual(['Give/Takeaways', 'Blocked Shots'])
    expect(cpu.d[6] & 0xffff).toBe(15)
    expect(cpu.read(MATCHUPVIS, 2)).toBe((18 - 8) * 16)
    // Penalties off: 11 rows and the three.
    w(OPTPEN, 0)
    cpu.call(base + 0xc)
    const noPen = rows(cpu.a[1])
    expect(noPen.length).toBe(14)
    expect(noPen[2]).toBe('Posts')
    expect(cpu.d[6] & 0xffff).toBe(13)
    expect(cpu.read(MATCHUPVIS, 2)).toBe((14 - 8) * 16)
    // With 14 rows nothing is drawn as it scrolls (the first 16 are all drawn at the start).
    w(VERTLINE, 0x72)
    cpu.call(base + 0x14)
    expect(drawn).toEqual([])
    // Penalties on: a scroll down from the top row 7 draws row 16 in row 0's place, from 8 row 17 in row 1's; from
    // 9 there is no row 18. A scroll up to row 0 draws it back. Each row's line is cleared first.
    w(OPTPEN, 1)
    for (const [entry, scroll, expected] of [
      [0x14, 0x72, [{ y: 0, text: '' }, { y: 0, text: 'Give/Takeaways', d6: 0 }]],
      [0x14, 0x82, [{ y: 2, text: '' }, { y: 2, text: 'Blocked Shots', d6: 0 }]],
      [0x14, 0x92, []],
      [0x10, 0x0e, [{ y: 0, text: '' }, { y: 0, text: 'Score', d6: 0 }]],
      [0x10, 0x1e, [{ y: 2, text: '' }, { y: 2, text: 'Shots', d6: 0 }]],
    ] as const) {
      drawn.length = 0
      w(VERTLINE, scroll)
      const d7 = cpu.d[7]
      cpu.call(base + entry)
      expect(drawn, scroll.toString(16)).toEqual(expected)
      // As StatScrollRow left it: d3 = the scroll / 16; the other registers kept.
      expect(cpu.d[3] & 0xffff).toBe(scroll >> 4)
      expect(cpu.d[7]).toBe(d7)
    }
  })

  it('goes with giveaways, blocked shots and time on ice, in any mix, and comes out of each', () => {
    const rom = open('nhl94.bin')
    for (const giveaways of [false, true]) {
      for (const blockedShots of [false, true]) {
        for (const timeOnIce of [false, true]) {
          const choices = { ...NO_HACKS, giveaways, blockedShots, timeOnIce }
          const without = applyHacks(rom, choices)
          const on = applyHacks(openRom(buildRom(without)), { ...choices, posts: true }).bytes
          const what = JSON.stringify(choices)
          expect(detectHacks(on), what).toEqual({ choices: { ...choices, posts: true }, unknown: [] })
          // The table places are the posts code's.
          const base = u32(on, 0x14724 + 2)
          expect(u32(on, 0xfde5e + 2)).toBe(base + 8)
          expect(u32(on, 0xfde6c + 2)).toBe(base + 0xc)
          // Off again: as the ROM had it without posts.
          const off = applyHacks(openRom(buildRom({ ...rom, bytes: on })), choices)
          expect(detectHacks(off.bytes), what).toEqual({ choices, unknown: [] })
          expect(Buffer.compare(buildRom(off), buildRom(grown(without, off.bytes.length))), what).toBe(0)
          // Giveaways or blocked shots taken out with posts kept.
          for (const out of [{ giveaways: false }, { blockedShots: false }]) {
            const kept = applyHacks(openRom(buildRom({ ...rom, bytes: on })), { ...choices, ...out, posts: true })
            expect(detectHacks(kept.bytes), what).toEqual({ choices: { ...choices, ...out, posts: true }, unknown: [] })
          }
        }
      }
    }
  })

  it('has its places to itself, with every other hack on, and goes in the box-score QR code', () => {
    const rom = open('nhl94.bin')
    const all: HackChoices = { ...ALL_HACKS, posts: false }
    const others = applyHacks(rom, all)
    for (const [at, , length] of SITES.filter(([at]) => at < 0xfde00)) expect(hex(others.bytes, at, length)).toBe(hex(rom.bytes, at, length))
    const on = applyHacks(openRom(buildRom(others)), { ...all, posts: true })
    expect(detectHacks(on.bytes)).toEqual({ choices: { ...all, posts: true }, unknown: [] })
    const off = applyHacks(openRom(buildRom(on)), all)
    expect(detectHacks(off.bytes)).toEqual({ choices: all, unknown: [] })
    // The box score: the posts, home then visitors.
    const spec = genesisBoxSpec('nhl94', BOX_CAPACITY, { posts: POSTS_RAM })
    const ram = new Map([[POSTS_RAM.home + 1, 3], [POSTS_RAM.away + 1, 2]])
    const box = readBoxScore(collectBoxScore(spec, 0xbeef, (at) => ram.get(at) ?? 0))
    expect(box.teamStats.posts).toEqual([3, 2])
    expect(box.unknownTags).toEqual([])
  })

  names.forEach((name) => {
    it(`${name}: goes in and comes out`, () => {
      const rom = open(name)
      const state = detectHacks(rom.bytes)
      if (state.unknown.includes('posts')) {
        expect(name).toContain('EVO')
        return
      }
      const on = openRom(buildRom(applyHacks(rom, { ...state.choices, posts: true })))
      expect(detectHacks(on.bytes).choices).toEqual({ ...state.choices, posts: true })
      const off = applyHacks(on, state.choices)
      expect(Buffer.compare(buildRom(off), buildRom(grown(applyHacks(rom, state.choices), off.bytes.length)))).toBe(0)
    })
  })
})
