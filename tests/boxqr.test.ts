import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BOX_CAPACITY, genesisQrBlob, genesisQrTarget, NHL94_QR, NHL95_QR, QR_TILES, renderTable, RENDER_FIXED_BLACK, RENDER_FIXED_WHITE, type GenesisQrGame, type GenesisQrSite } from '../src/core/boxqr'
import { boxScoreFromText, collectBoxScore, genesisBoxSpec, readBoxScore, type BoxExtras, type BoxSpec } from '../src/core/boxscore'
import { applyHacks, detectHacks } from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { encodeQr, readQrPicture } from '../src/core/qr'
import { M68k } from './m68k'

// The box-score QR code's 68000 code, run in the small interpreter over a made-up game's RAM: the screen it draws,
// rebuilt from its writes to the video chip, read back as a QR code, must be the box score boxscore.ts makes.

describe('the render table', () => {
  it('draws the code encodeQr makes from the same buffer', () => {
    // A buffer laid out as the ROM's: data codewords block by block, then each block's error correction.
    const text = 'NOSE4WEB:HELLO'
    const code = encodeQr(text, 21, 'M', 0)
    const table = renderTable()
    expect(table.length).toBe(QR_TILES * 64)
    // Rebuild the modules from the table and the interleaved codewords run back into the ROM's buffer order.
    const modules = new Uint8Array(101 * 101)
    const data = new Uint8Array(1156)
    // encodeQr's codewords in the buffer's order, from the modules themselves: every non-fixed entry's bit.
    let n = 0
    for (let u = 0; u < QR_TILES; u++) {
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          for (let k = 0; k < 4; k++) {
            const x = ((u % 13) + (k & 1 ? 13 : 0)) * 4 + col
            const y = (Math.floor(u / 13) + (k & 2 ? 13 : 0)) * 4 + row
            const e = table[n++]
            if (x >= 101 || y >= 101) {
              expect(e).toBe(RENDER_FIXED_WHITE)
              continue
            }
            if (e >= 0x8000) {
              expect(code.modules[y * 101 + x]).toBe(e === RENDER_FIXED_BLACK ? 1 : 0)
              modules[y * 101 + x] = e & 1
              continue
            }
            const bit = code.modules[y * 101 + x] ^ (e & 0x4000 ? 1 : 0)
            const at = (e & 0x3fff) >> 3
            if (bit) data[at] |= 1 << (e & 7)
            modules[y * 101 + x] = code.modules[y * 101 + x]
          }
        }
      }
    }
    expect([...modules]).toEqual([...code.modules])
    // The data codewords read back block by block: alphanumeric mode, 14 characters.
    expect(data[0] >> 4).toBe(2)
  })
})

const NHL94: Omit<GenesisQrGame, 'joy' | 'exit' | 'black' | 'wait'> = {
  game: 'nhl94', buffer: 0xffe000, gsp: 0xffc466, gmode: 0xffc2ea, palette: 0xffbd28, vdpVars: 0xffb000, kind: 1, firstTile: 0xa0,
}
const JOY = 0x200
const WAIT = 0x210
const BLACK = 0x220
const EXIT = 0x230
const AT = 0x100000
const LOOP = 0x300

class Vdp {
  vram = new Uint8Array(0x10000)
  cram = new Uint16Array(64)
  vsram = new Uint16Array(40)
  regs = new Uint8Array(32)
  private code = 0
  private address = 0
  private half: number | null = null
  control(size: number, value: number) {
    if (size === 4) {
      this.command(value >>> 0)
      return
    }
    if (this.half === null && (value & 0xc000) === 0x8000) {
      this.regs[(value >> 8) & 0x1f] = value & 0xff
      return
    }
    if (this.half === null) this.half = value
    else {
      this.command(((this.half << 16) | value) >>> 0)
      this.half = null
    }
  }
  private command(cmd: number) {
    this.code = ((cmd >>> 30) & 3) | ((cmd >>> 2) & 0x3c)
    this.address = ((cmd >>> 16) & 0x3fff) | ((cmd & 3) << 14)
  }
  data(size: number, value: number) {
    if (size === 4) {
      this.data(2, value >>> 16)
      this.data(2, value & 0xffff)
      return
    }
    if (this.code === 1) {
      this.vram[this.address & 0xfffe] = value >> 8
      this.vram[(this.address & 0xfffe) + 1] = value & 0xff
    } else if (this.code === 3) this.cram[(this.address >> 1) & 63] = value
    else if (this.code === 5) this.vsram[(this.address >> 1) % 40] = value
    else throw new Error(`video write with code ${this.code}`)
    this.address = (this.address + (this.regs[15] || 2)) & 0xffff
  }
  // The colour (0 black .. 255 white) at a screen pixel: plane A over plane B, through the palettes.
  pixel(x: number, y: number, planeA: number, planeB: number): number | null {
    const cell = (base: number) => {
      const w = (this.vram[base + ((y >> 3) * 64 + (x >> 3)) * 2] << 8) | this.vram[base + ((y >> 3) * 64 + (x >> 3)) * 2 + 1]
      const tile = w & 0x7ff
      const byte = this.vram[tile * 32 + (y & 7) * 4 + ((x & 7) >> 1)]
      const v = x & 1 ? byte & 15 : byte >> 4
      return { v, line: (w >> 13) & 3 }
    }
    const a = cell(planeA)
    const b = a.v ? a : cell(planeB)
    const colour = b.v ? this.cram[b.line * 16 + b.v] : this.cram[this.regs[7] & 63]
    return colour === 0xeee ? 255 : colour === 0 ? 0 : null
  }
}

function madeUpRom() {
  const rom = new Uint8Array(0x120000).fill(0xff)
  rom[0x18e] = 0xbe
  rom[0x18f] = 0xef
  const spec = genesisBoxSpec('nhl94', BOX_CAPACITY, { giveaways: { home: 0xffe810, away: 0xffe830 } })
  rom.set(genesisQrBlob(AT, { ...NHL94, joy: JOY, exit: EXIT, black: BLACK, wait: WAIT }, spec), AT)
  // The Player Stats loop's place: jsr Hook, then back to the menu (ExitStatsScreen returns there too).
  rom.set([0x4e, 0xb9, 0x00, 0x10, 0x00, 0x00, 0x4e, 0x75], LOOP)
  return { rom, spec, routines: { joy: JOY, wait: WAIT, black: BLACK, exit: EXIT } }
}

function makeGame(made: { rom: Uint8Array; spec: BoxSpec; routines: { joy: number; wait: number; black: number; exit: number }; game?: GenesisQrGame } = madeUpRom()) {
  const { rom, spec, routines } = made
  const g = made.game ?? NHL94_QR.game
  const vdp = new Vdp()
  const presses: number[] = []
  let exited = 0
  const cpu = new M68k(rom, {
    [routines.joy]: (c) => void (c.d[1] = presses.shift() ?? 0x80),
    [routines.wait]: () => {},
    [routines.black]: () => {},
    [routines.exit]: () => void exited++,
  })
  cpu.io = (at, size, value) => (at >= 0xc00004 ? vdp.control(size, value) : vdp.data(size, value))
  const w = (at: number, size: 1 | 2 | 4, value: number) => cpu.write(at, size, value)
  w(g.gsp, 2, 4)
  w(g.vdpVars, 2, 0xfc00)
  w(g.vdpVars + 2, 2, 0xf800)
  w(g.vdpVars + 4, 2, 0xc000)
  w(g.vdpVars + 6, 2, 6)
  w(g.vdpVars + 8, 2, 0xe000)
  w(g.vdpVars + 0xc, 2, 0xb000)
  w(g.vdpVars + 0xe, 2, 6)
  for (let i = 0; i < 64; i++) w(g.palette + 2 * i, 2, i * 3)
  if (g.game === 'nhl95') {
    // NHL '95's teams and a few of its stats (team structs $FFC288 / $FFC5EE).
    w(0xffbf54, 2, 9)
    w(0xffbf56, 2, 22)
    w(0xffc288, 2, 27)
    w(0xffc5ee, 2, 35)
    for (let p = 0; p < 26; p++) w(0xffc288 + 0xea + p, 1, (p * 5) % 7)
    w(0xffea14, 1, 6)
  }
  // A game: teams, stats, a scoring summary and penalties.
  w(0xffc330, 2, 3)
  w(0xffc332, 2, 17)
  const home = 0xffc6ce
  const away = 0xffca32
  w(home, 2, 31)
  w(away, 2, 24)
  w(home + 0x0c, 2, 4)
  w(away + 0x0c, 2, 2)
  for (let p = 0; p < 26; p++) {
    w(home + 0xe8 + p, 1, (p * 7) % 5)
    w(away + 0xe8 + p, 1, (p * 3) % 4)
    w(home + 0x136 + 2 * p, 2, p * 41)
    w(home + 0x11c + p, 1, p % 3)
  }
  w(home + 0xb4 + 5, 1, 2)
  w(home + 0xce + 7, 1, 1)
  w(away + 0xb4 + 2, 1, 1)
  w(0xffc472, 2, 12)
  for (const [e, [time, flags, scorer, a1, a2]] of [[0x4000 | 300, 0x02, 5, 7, 0xff], [0x8000 | 61, 0x83, 2, 0xff, 0xff]].entries()) {
    w(0xffc474 + 6 * e, 2, time)
    w(0xffc476 + 6 * e, 1, flags)
    w(0xffc477 + 6 * e, 1, scorer)
    w(0xffc478 + 6 * e, 1, a1)
    w(0xffc479 + 6 * e, 1, a2)
  }
  w(0xffc5dc, 2, 8)
  w(0xffc5de, 2, 500)
  w(0xffc5e0, 1, 0x92)
  w(0xffc5e1, 1, 11)
  w(0xffc5e2, 2, 0x4000 | 12)
  w(0xffc5e4, 1, 0x1e)
  w(0xffc5e5, 1, 4)
  w(0xffe814, 1, 3)
  w(0xffe875, 1, 2)
  w(0xffe8b1, 1, 5)
  cpu.a[7] = 0xfffe00
  cpu.d[7] = 0
  return { cpu, vdp, spec, presses, exited: () => exited }
}

// The screen drawn, read as a QR code. Plane A and the window must be blank, no scroll, backdrop colour 0.
function screenText(vdp: Vdp): string {
  expect(vdp.vsram[0]).toBe(0)
  expect(vdp.regs[7]).toBe(0)
  const grey = new Uint8Array(320 * 224)
  for (let y = 0; y < 224; y++) {
    for (let x = 0; x < 320; x++) {
      const p = vdp.pixel(x, y, 0xc000, 0xe000)
      if (p === null) throw new Error(`pixel ${x},${y} neither black nor white`)
      grey[y * 320 + x] = p
    }
  }
  return new TextDecoder().decode(readQrPicture(grey, 320, 224))
}

describe('the 68000 code', () => {
  it('shows the box score as a QR code that reads back, then leaves the stats screen', () => {
    const { cpu, vdp, spec, presses, exited } = makeGame()
    presses.push(0x20, 0, 0, 0x80)
    const expected = collectBoxScore(spec, 0xbeef, (at) => cpu.read(at, 1))
    const last: string[] = []
    cpu.trace = (pc) => {
      last.push(`${(pc - AT).toString(16)} a7=${cpu.a[7].toString(16)}`)
      if (last.length > 12) last.shift()
    }
    try {
      cpu.call(LOOP)
    } catch (e) {
      throw new Error(`${String(e)}\n${last.join('\n')}`)
    }
    expect(exited()).toBe(1)
    const text = screenText(vdp)
    expect([...boxScoreFromText(text)]).toEqual([...expected])
    const box = readBoxScore(boxScoreFromText(text))
    expect(box.teams).toEqual([3, 17])
    expect(box.penalties).toHaveLength(2)
    // palfadenew as it was.
    for (let i = 0; i < 64; i++) expect(cpu.read(0xffbd28 + 2 * i, 2)).toBe(i * 3)
  })

  it('does nothing without C, during the game, on playoff stats or with a highlight in', () => {
    for (const change of ['noC', 'period', 'playoff', 'highlight'] as const) {
      const { cpu, vdp, presses, exited } = makeGame()
      presses.push(change === 'noC' ? 0x40 : 0x20)
      if (change === 'period') cpu.write(0xffc466, 2, 2)
      if (change === 'playoff') cpu.d[7] = 1
      if (change === 'highlight') cpu.write(0xffc2ea, 2, 0x10)
      cpu.d[3] = 0x80
      cpu.call(LOOP)
      expect(exited(), change).toBe(0)
      expect(vdp.cram.every((c) => c === 0), change).toBe(true)
      // NHL 94's hook makes the btst #7,d3 it took the place of: Start held sets Z clear.
      expect(cpu.d[1] & 0xff).toBe(change === 'noC' ? 0x40 : 0x20)
    }
  })
})

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))

// The hacked ROM with a call to the hook's target at its end, and the game's routines played by the test.
function installed(bytes: Uint8Array, extras: BoxExtras, site: GenesisQrSite = NHL94_QR) {
  const target = genesisQrTarget(bytes, site)
  if (typeof target !== 'number') throw new Error('no box-score code')
  const rom = new Uint8Array(bytes.length + 16).fill(0xff)
  rom.set(bytes)
  const at = bytes.length
  rom.set([0x4e, 0xb9, target >>> 24, (target >> 16) & 0xff, (target >> 8) & 0xff, target & 0xff, 0x4e, 0x75], at)
  const g = site.game
  const game = makeGame({ rom, spec: genesisBoxSpec(g.game, BOX_CAPACITY, extras), routines: { joy: g.joy, wait: g.wait, black: g.black, exit: g.exit }, game: g })
  return { ...game, at, checksum: (bytes[0x18e] << 8) | bytes[0x18f] }
}

const NHL95_ROMS = ['NHL95/NHL_95.bin', 'NHL95/W18.bin', 'NHL95/W18p.bin'].filter((name) => existsSync(path(name)))
describe.skipIf(NHL95_ROMS.length === 0)('in NHL 95', () => {
  it.each(NHL95_ROMS)('%s: goes in at the Player Stats loop, draws the box score and comes out again', (name) => {
    const rom = openRom(new Uint8Array(readFileSync(path(name))))
    const without = detectNhl95Hacks(rom.bytes)
    expect(without.choices.boxScoreQr).toBe(false)
    const on = openRom(buildRom(applyNhl95Hacks(rom, { ...without.choices, boxScoreQr: true, giveaways: true })))
    const state = detectNhl95Hacks(on.bytes).choices
    expect(state).toEqual({ ...without.choices, boxScoreQr: true, giveaways: true })
    const extras: BoxExtras = { giveaways: { home: 0xffea10, away: 0xffea30 }, takeaways: { home: 0xffea50, away: 0xffea70 } }
    const { cpu, vdp, spec, presses, exited, at, checksum } = installed(on.bytes, extras, NHL95_QR)
    presses.push(0x20, 0x80)
    const expected = collectBoxScore(spec, checksum, (a) => cpu.read(a, 1))
    cpu.call(at)
    expect(exited()).toBe(1)
    const text = screenText(vdp)
    expect([...boxScoreFromText(text)]).toEqual([...expected])
    const box = readBoxScore(boxScoreFromText(text))
    expect(box.game).toBe('nhl95')
    expect(box.teams).toEqual([9, 22])
    expect(box.players[4].giveaways).toBe(6)
    for (let i = 0; i < 64; i++) expect(cpu.read(0xffb942 + 2 * i, 2)).toBe(i * 3)
    const off = applyNhl95Hacks(on, { ...state, boxScoreQr: false, giveaways: false })
    expect(detectNhl95Hacks(off.bytes).choices).toEqual(without.choices)
    expect(Buffer.from(off.bytes.subarray(0x92690, 0x926b0))).toEqual(Buffer.from(rom.bytes.subarray(0x92690, 0x926b0)))
  })
})

describe.skipIf(!existsSync(path('nhl94.bin')))('in NHL 94', () => {
  const open = () => openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))

  it('goes in at the Player Stats loop, draws the box score and comes out again', () => {
    const rom = open()
    const without = detectHacks(rom.bytes)
    expect(without.choices.boxScoreQr).toBe(false)
    const on = openRom(buildRom(applyHacks(rom, { ...without.choices, boxScoreQr: true })))
    expect(detectHacks(on.bytes).choices).toEqual({ ...without.choices, boxScoreQr: true })
    expect(Buffer.from(on.bytes.subarray(0x9508 + 6, 0x9510)).toString('hex')).toBe('4e71')
    const { cpu, vdp, spec, presses, exited, at, checksum } = installed(on.bytes, {})
    presses.push(0x20, 0x10)
    const expected = collectBoxScore(spec, checksum, (a) => cpu.read(a, 1))
    cpu.call(at)
    expect(exited()).toBe(1)
    const box = readBoxScore(boxScoreFromText(screenText(vdp)))
    expect([...boxScoreFromText(screenText(vdp))]).toEqual([...expected])
    expect(box.players.some((p) => p.giveaways !== undefined)).toBe(false)
    const off = applyHacks(on, { ...detectHacks(on.bytes).choices, boxScoreQr: false })
    expect(detectHacks(off.bytes).choices).toEqual(without.choices)
    expect(Buffer.from(off.bytes.subarray(0x9500, 0x9520))).toEqual(Buffer.from(rom.bytes.subarray(0x9500, 0x9520)))
  })

  it('carries giveaways, takeaways and blocked shots when those are on, and checks in place of PIM', () => {
    const rom = open()
    const without = detectHacks(rom.bytes).choices
    const on = openRom(buildRom(applyHacks(rom, { ...without, boxScoreQr: true, giveaways: true, blockedShots: true, bodychecks: 'on' })))
    expect(detectHacks(on.bytes).choices.boxScoreQr).toBe(true)
    const extras: BoxExtras = { pimIsChecks: true, giveaways: { home: 0xffe810, away: 0xffe830 }, takeaways: { home: 0xffe850, away: 0xffe870 }, blocks: { home: 0xffe890, away: 0xffe8b0 } }
    const { cpu, vdp, spec, presses, at, checksum } = installed(on.bytes, extras)
    presses.push(0x20, 0x10)
    const expected = collectBoxScore(spec, checksum, (a) => cpu.read(a, 1))
    cpu.call(at)
    const text = screenText(vdp)
    expect([...boxScoreFromText(text)]).toEqual([...expected])
    const box = readBoxScore(boxScoreFromText(text))
    expect(box.players[4].giveaways).toBe(3)
    expect(box.players[26 + 5].takeaways).toBe(2)
    expect(box.players[26 + 1].blocks).toBe(5)
  })
})
