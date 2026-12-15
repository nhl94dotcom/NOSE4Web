import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BOX_CAPACITY, genesisQrBlob, genesisQrTarget, NHL94_QR, NHL95_QR, QR_TILES, renderTable, RENDER_FIXED_BLACK, RENDER_FIXED_WHITE, findSnesQrSite, SNES_HOOK, snesQrBlob, snesQrExtras, snesQrTarget, type GenesisQrGame, type GenesisQrSite, type SnesQrSite } from '../src/core/boxqr'
import { boxScoreFromText, collectBoxScore, genesisBoxSpec, readBoxScore, snesBoxSpec, type BoxExtras, type BoxSpec } from '../src/core/boxscore'
import { Snes } from './cpus'
import { snesHomeTeamAddress } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { applyHacks, boxScoreQrOutdated, detectHacks } from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks, nhl95BoxScoreQrOutdated } from '../src/core/nhl95hacks'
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

function makeGame(
  made: { rom: Uint8Array; spec: BoxSpec; routines: { joy: number; wait: number; black: number; exit: number }; game?: GenesisQrGame; stubs?: Record<number, (cpu: M68k) => void> } = madeUpRom(),
) {
  const { rom, spec, routines } = made
  const g = made.game ?? NHL94_QR.game
  const vdp = new Vdp()
  const presses: number[] = []
  let exited = 0
  const cpu = new M68k(rom, {
    ...made.stubs,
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
      // gmhl: bit 4 of gmode's first byte, as the game tests it (btst #gmhl,(gmode).w).
      if (change === 'highlight') cpu.write(0xffc2ea, 1, 0x10)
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

// ------------------------------------------------------------------------------------------- the SNES

class Ppu {
  vram = new Uint8Array(0x10000)
  cgram = new Uint16Array(256)
  regs = new Uint8Array(256)
  private vaddr = 0
  private cgaddr = 0
  private cglow: number | null = null
  private scroll = new Map<number, number[]>()
  write(port: number, value: number) {
    const r = port & 0xff
    this.regs[r] = value
    if (r === 0x0d || r === 0x0e) this.scroll.set(r, [...(this.scroll.get(r) ?? []), value].slice(-2))
    if (r === 0x16) this.vaddr = (this.vaddr & 0xff00) | value
    if (r === 0x17) this.vaddr = (this.vaddr & 0xff) | (value << 8)
    if (r === 0x18) this.vram[(this.vaddr * 2) & 0xffff] = value
    if (r === 0x19) {
      this.vram[(this.vaddr * 2 + 1) & 0xffff] = value
      if (this.regs[0x15] & 0x80) this.vaddr = (this.vaddr + 1) & 0x7fff
    }
    if (r === 0x21) {
      this.cgaddr = value
      this.cglow = null
    }
    if (r === 0x22) {
      if (this.cglow === null) this.cglow = value
      else {
        this.cgram[this.cgaddr++ & 0xff] = this.cglow | (value << 8)
        this.cglow = null
      }
    }
  }
  scrollOf = (r: number) => {
    const [low, high] = this.scroll.get(r) ?? [0, 0]
    return low | (high << 8)
  }
  // BG1 (mode 1, 4bpp), its map and characters as the registers say; 0 black, 255 white, null anything else.
  pixel(x: number, y: number): number | null {
    const map = (this.regs[0x07] >> 2) * 0x400 * 2
    const chars = (this.regs[0x0b] & 0x0f) * 0x1000 * 2
    const line = (y + this.scrollOf(0x0e) + 1) & 0xff
    const col = (x + this.scrollOf(0x0d)) & 0xff
    const at = map + ((line >> 3) * 32 + (col >> 3)) * 2
    const w = this.vram[at] | (this.vram[at + 1] << 8)
    const tile = chars + (w & 0x3ff) * 32
    const row = line & 7
    const bit = 7 - (col & 7)
    let v = 0
    for (let p = 0; p < 4; p++) v |= ((this.vram[tile + (p >> 1) * 16 + row * 2 + (p & 1)] >> bit) & 1) << p
    const colour = this.cgram[v ? ((w >> 10) & 7) * 16 + v : 0]
    return colour === 0x7fff ? 255 : colour === 0 ? 0 : null
  }
}

// Where two Genesis ROMs differ (the longer one's extra bytes counted unless blank; not the header's checksum and
// ROM end, which follow the size), the first 10.
function changedOffsets(a: Uint8Array, b: Uint8Array): number[] {
  const out: number[] = []
  for (let i = 0; i < Math.max(a.length, b.length) && out.length < 10; i++) {
    if (i === 0x18e || i === 0x18f || (i >= 0x1a4 && i < 0x1a8)) continue
    const x = i < a.length ? a[i] : 0xff
    const y = i < b.length ? b[i] : 0xff
    if (x !== y && !(i >= Math.min(a.length, b.length) && (x === 0 || y === 0))) out.push(i)
  }
  return out
}

const SNES_AT = 0x48123 // ROM offset: bank $89, not at its start (the code moved)

// PlayerStatsScreen as the hook has it: a word pushed (a2), then the loop's jsl; the stub pulls the word and returns
// where the code does not take over, PlayerStatsScreen_exit (pla / rtl in the made-up ROM) where it does.
function snesCaller(cpu: Snes, hook: number): number {
  ;[0xf4, 0, 0, 0x22, hook & 0xff, (hook >> 8) & 0xff, hook >> 16, 0x68, 0x6b].forEach((b, i) => cpu.write(0x7e1f00 + i, b))
  return 0x7e1f00
}

function snesGame(shift: number, extras: BoxExtras, presses: number[]) {
  const rom = new Uint8Array(0x100000).fill(0xff)
  rom[0x7fde] = 0x34
  rom[0x7fdf] = 0x12
  const site: SnesQrSite = {
    site: 0, original: new Uint8Array(4), processInput: 0x9b852c, readPads: 0x9b8017, getpzjoy: 0x9b851f, waitFrame: 0x808583,
    forceblack: 0x8086a9, screenOn: 0x8086bd, exit: 0x808100, d1: 0xa9,
  }
  rom.set([0x68, 0x6b], 0x100)
  const spec = snesBoxSpec(BOX_CAPACITY, shift, extras)
  rom.set(snesQrBlob(SNES_AT, site, spec, 0x1630 + shift), SNES_AT)
  const cpu = new Snes(rom, shift !== 0)
  const ppu = new Ppu()
  cpu.io = (port, value) => ppu.write(port, value)
  const base = ((0x80 | (SNES_AT >> 15)) << 16) | (0x8000 + (SNES_AT & 0x7fff))
  const calls: string[] = []
  // The SA-1 builds' direct page is $3000 (d1 at $30A9); a stale $00A9 must not open the code.
  if (shift) {
    cpu.dp = 0x3000
    cpu.setWord(0x00a9, 0x0040)
  }
  const d1 = () => cpu.setWord(cpu.dp + 0xa9, presses.shift() ?? 0)
  const hooks = new Map<number, () => void>([
    [base + 0, () => (calls.push('processInput'), d1())],
    [base + 4, () => calls.push('waitFrame')],
    [base + 8, () => calls.push('readPads')],
    [base + 12, () => (calls.push('getpzjoy'), d1())],
    [base + 16, () => calls.push('forceblack')],
    [base + 20, () => calls.push('screenOn')],
  ])
  // A game: gsp 4, teams, stats, a summary.
  const w = (at: number, v: number) => cpu.setWord(at, v)
  w(0x1630 + shift, 4)
  w(0x1c98 + shift, 12)
  w(0x1c9a + shift, 25)
  for (let p = 0; p < 26; p++) {
    cpu.write(0x18ee + shift + p, p % 3)
    cpu.write(0x1956 + shift + 26 + p, (p * 7) % 9)
    cpu.write(0x198a + shift + p, (p * 2) % 5)
  }
  w(0x1742 + shift, 3)
  w(0x177a + shift + 2, 31)
  // The scoring summary: bank $40 in the SA-1 builds; bank $7E then holds junk the code must not take.
  const scoring = shift ? 0x40313a : 0x7e313a
  w(scoring, 12)
  for (let i = 0; i < 12; i++) cpu.write(scoring + 2 + i, 0x20 + i)
  if (shift) w(0x7e313a, 30)
  // Visitors' one-timer goals, the team block's last word.
  w(0x17dc + shift, 2)
  w(0x163c + shift, 3)
  for (let i = 0; i < 12; i++) cpu.write(0x163e + shift + i, 0x40 + i)
  if (extras.giveaways) {
    const g = extras.giveaways.home
    cpu.write(g + 2, 4)
    cpu.write(extras.takeaways!.away + 2, 7)
  }
  if (extras.blocks) cpu.write(extras.blocks.away + 3, 2)
  return { cpu, ppu, spec, hooks, calls, start: snesCaller(cpu, base + SNES_HOOK) }
}

function snesScreenGrey(ppu: Ppu): Uint8Array {
  const grey = new Uint8Array(256 * 224)
  for (let y = 0; y < 224; y++) {
    for (let x = 0; x < 256; x++) {
      const p = ppu.pixel(x, y)
      if (p === null) throw new Error(`pixel ${x},${y} neither black nor white`)
      grey[y * 256 + x] = p
    }
  }
  return grey
}

function snesScreenText(ppu: Ppu): string {
  return new TextDecoder().decode(readQrPicture(snesScreenGrey(ppu), 256, 224))
}

describe('the 65816 code', () => {
  it.each([0, 0x6000])('shows the box score as a QR code that reads back (shift %s), then leaves', (shift) => {
    const extras = snesQrExtras(shift, { giveaways: true, blocks: true, pimIsChecks: false })
    const { cpu, ppu, spec, hooks, calls, start } = snesGame(shift, extras, [0x0040, 0, 0, 0x0080])
    const expected = collectBoxScore(spec, 0x1234, (at) => cpu.read(at))
    cpu.run(start, hooks)
    expect(calls).toEqual(['processInput', 'forceblack', 'screenOn', 'waitFrame', 'readPads', 'getpzjoy', 'waitFrame', 'readPads', 'getpzjoy', 'waitFrame', 'readPads', 'getpzjoy'])
    expect(ppu.regs[0x2c]).toBe(1)
    const text = snesScreenText(ppu)
    expect([...boxScoreFromText(text)]).toEqual([...expected])
    const box = readBoxScore(boxScoreFromText(text))
    expect(box.game).toBe('snes')
    expect(box.teams).toEqual([12, 25])
    expect(box.players[1].giveaways).toBe(4)
    expect(box.players[26 + 1].takeaways).toBe(7)
    expect(box.players[26 + 3].blocks).toBe(2)
    expect(box.teamStats.oneTimerGoals).toEqual([0, 2])
    // 12 bytes, 2 entries (not bank $7E's 30 on the SA-1).
    expect(box.scoring).toHaveLength(2)
  })

  const SNES_QR_ROMS = ['NHL94.smc', 'NHL94_Classic.smc', 'SDL16.smc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc', 'SA1_60fps_league.smc'].filter((name) => existsSync(path(name)))
  it.skipIf(SNES_QR_ROMS.length === 0).each(SNES_QR_ROMS)('goes in and out of %s, and its code reads back', (name) => {
    const rom = openRom(new Uint8Array(readFileSync(path(name))))
    const before = detectSnesHacks(rom.bytes)
    expect([before.choices.boxScoreQr, before.unknown.includes('boxScoreQr')]).toEqual([false, false])
    const counts = before.unknown.includes('giveaways') || before.unknown.includes('blockedShots') ? {} : { giveaways: true, blockedShots: true }
    const on = applySnesHacks(rom, { boxScoreQr: true, ...counts })
    const state = detectSnesHacks(on.bytes)
    expect(state.choices.boxScoreQr).toBe(true)
    expect(state.unknown).toEqual(before.unknown)
    const again = applySnesHacks(on, { boxScoreQr: true })
    expect(Buffer.compare(again.bytes, on.bytes)).toBe(0)
    // The code from the hacked ROM, the game's routines played by the test.
    const site = findSnesQrSite(on.bytes)!
    const code = snesQrTarget(on.bytes, site)!
    const base = ((0x80 | (code >> 15)) << 16) | (0x8000 + (code & 0x7fff))
    const shift = snesHomeTeamAddress(on.bytes)! - 0x1c98
    // PlayerStatsScreen_exit is the test's (pla / rtl in snesCaller), as the game's goes on to redraw the screen.
    const run = on.bytes.slice()
    run.set([0x07, 0x1f, 0x7e], code + 25)
    const cpu = new Snes(run, shift !== 0)
    const ppu = new Ppu()
    cpu.io = (port, value) => ppu.write(port, value)
    const presses = [0x0040, 0x0080]
    // The SA-1 builds' direct page is $3000 (they set it with lda #$3000 / tcd).
    if (shift) cpu.dp = 0x3000
    const d1 = () => cpu.setWord(cpu.dp + 0xa9, presses.shift() ?? 0)
    const hooks = new Map<number, () => void>([[base, d1], [base + 4, () => {}], [base + 8, () => {}], [base + 12, d1], [base + 16, () => {}], [base + 20, () => {}]])
    cpu.setWord(0x1630 + shift, 4)
    cpu.setWord(0x1c98 + shift, 3)
    cpu.setWord(0x1c9a + shift, 9)
    // Few stats: the code's fixed modules once came from the buffer, right only where its first byte happened to be.
    for (let p = 0; p < 52; p += 9) cpu.write(0x18ee + shift + p, p % 4)
    // Bodychecks on (SDL16 has the Vault's): their counts too, at $168E.
    const extras: BoxExtras = {
      ...snesQrExtras(shift, { giveaways: !!counts.giveaways, blocks: !!counts.blockedShots, pimIsChecks: false }),
      ...(state.choices.bodychecks && { checks: { home: 0x168e + shift, away: 0x168e + shift + 26 } }),
    }
    if (extras.giveaways) cpu.write(extras.giveaways.home + 4, 6)
    if (extras.blocks) cpu.write(extras.blocks.away + 2, 3)
    const checksum = on.bytes[0x7fde] | (on.bytes[0x7fdf] << 8)
    const expected = collectBoxScore(snesBoxSpec(BOX_CAPACITY, shift, extras), checksum, (at) => cpu.read(at))
    cpu.run(snesCaller(cpu, base + SNES_HOOK), hooks)
    const text = snesScreenText(ppu)
    expect([...boxScoreFromText(text)]).toEqual([...expected])
    const box = readBoxScore(boxScoreFromText(text))
    expect(box.teams).toEqual([3, 9])
    if (extras.giveaways) expect(box.players[2].giveaways).toBe(6)
    if (extras.blocks) expect(box.players[26 + 2].blocks).toBe(3)
    // Out again: the ROM as it was, but for any growth (left 2 MB, its header's size too).
    const off = applySnesHacks(on, { boxScoreQr: false, ...(counts.giveaways && { giveaways: false, blockedShots: false }) })
    expect(detectSnesHacks(off.bytes).choices.boxScoreQr).toBe(false)
    const was = rom.bytes.slice()
    if (off.bytes.length > was.length) was[0x7fd7] = off.bytes[0x7fd7]
    expect(Buffer.compare(off.bytes.subarray(0, was.length), was)).toBe(0)
    expect(off.bytes.subarray(rom.bytes.length).every((b) => b === 0xff)).toBe(true)
  }, 120000)

  // The game-over menu's QR Code item and the code after the game: the game's routines played by the test.
  const SNES_MENU_ROMS = ['NHL94.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc'].filter((name) => existsSync(path(name)))
  it.skipIf(SNES_MENU_ROMS.length === 0).each(SNES_MENU_ROMS)('%s: QR Code last in the game-over menu, and the code after the game', (name) => {
    const rom = openRom(new Uint8Array(readFileSync(path(name))))
    const on = applySnesHacks(rom, { boxScoreQr: true, boxScoreQrAfter: true })
    const state = detectSnesHacks(on.bytes)
    expect([state.choices.boxScoreQr, state.choices.boxScoreQrAfter, state.vaultVersions?.includes('boxScoreQr')]).toEqual([true, true, false])
    const offset = (address: number) => ((address >> 16) & 0x7f) * 0x8000 + (address & 0x7fff)
    const long = (at: number) => on.bytes[at] | (on.bytes[at + 1] << 8) | (on.bytes[at + 2] << 16)
    const bases = [...Buffer.from(on.bytes).toString('hex').matchAll(/a5a9898080d0045c/g)].map((m) => m.index / 2).filter((at) => at % 1 === 0)
    expect(bases).toHaveLength(1)
    const at = bases[0]
    const base = ((0x80 | (at >> 15)) << 16) | (0x8000 + (at & 0x7fff))
    // Pausemode_menu's count at gsp 4: 16; the copied lists, with QR Code and its handler last.
    const count = Buffer.from(on.bytes).indexOf(Buffer.from('a910008db91e', 'hex')) >= 0 || Buffer.from(on.bytes).indexOf(Buffer.from('a910008db97e', 'hex')) >= 0
    expect(count).toBe(true)
    const handlers = at + 108
    expect(long(handlers + 15 * 4)).toBe(base)
    let text = handlers + 16 * 4
    const items: string[] = []
    for (let i = 0; i < 16; i++) {
      const length = on.bytes[text] | (on.bytes[text + 1] << 8)
      items.push(Buffer.from(on.bytes.subarray(text + 2, text + length)).toString('latin1'))
      text += length
    }
    expect([items[0], items[5], items[15]]).toEqual(['Exit Game', 'Player Stats', 'QR Code'])
    const site = findSnesQrSite(on.bytes)!
    const qr = snesQrTarget(on.bytes, site)!
    const qrBase = ((0x80 | (qr >> 15)) << 16) | (0x8000 + (qr & 0x7fff))
    expect(long(at + 96)).toBe(qrBase + 0x89)
    const shift = snesHomeTeamAddress(on.bytes)! - 0x1c98
    const [poll, statsExit, done, intermission, setup] = [long(at + 8), long(at + 16), long(at + 20), long(at + 74), long(at + 92)]
    const run = (start: number, press: number, set: (cpu: Snes) => void) => {
      const bytes = on.bytes.slice()
      // PauseSubmenuDone, PauseMenuPoll and Intermission played as 1, 2 or 3 to $7E:1E00 / rtl.
      for (const [to, value] of [[done, 1], [poll, 2], [intermission, 3]]) bytes.set([0xa9, value, 0, 0x8f, 0x00, 0x1e, 0x7e, 0x6b], offset(to))
      const cpu = new Snes(bytes, shift !== 0)
      const ppu = new Ppu()
      cpu.io = (port, value) => ppu.write(port, value)
      if (shift) cpu.dp = 0x3000
      const calls: string[] = []
      const presses = [0x0040]
      const pads: number[] = []
      cpu.setWord(cpu.dp + 0xa9, press)
      // The item's lda d1 (as the game's own handlers have it): the test's CPU takes direct page operands without D.
      cpu.setWord(0xa9, press)
      const hooks = new Map<number, () => void>([
        [setup, () => void calls.push('setup')],
        [statsExit, () => void calls.push('exit')],
        [qrBase + 4, () => {}],
        [qrBase + 8, () => {}],
        [qrBase + 12, () => {
          pads.push(cpu.word(0x0ac6 + shift))
          cpu.setWord(cpu.dp + 0xa9, presses.shift() ?? 0)
        }],
        [qrBase + 16, () => {}],
        [qrBase + 20, () => {}],
      ])
      cpu.setWord(0x1630 + shift, 4)
      cpu.setWord(0x1c98 + shift, 3)
      cpu.setWord(0x1c9a + shift, 9)
      set(cpu)
      const expected = collectBoxScore(snesBoxSpec(BOX_CAPACITY, shift, snesQrExtras(shift, { giveaways: false, blocks: false, pimIsChecks: false })), on.bytes[0x7fde] | (on.bytes[0x7fdf] << 8), (a) => cpu.read(a))
      cpu.run(snesCaller(cpu, start), hooks)
      return { cpu, ppu, calls, pads, expected, went: cpu.read(0x7e1e00) }
    }
    // The item: nothing but back to the menu's poll without A or B; with A, the code, then ExitStatsScreen.
    expect(run(base, 0x0040, () => {}).went).toBe(2)
    const item = run(base, 0x0080, () => {})
    expect([item.calls, item.went]).toEqual([['setup', 'exit'], 1])
    expect([...boxScoreFromText(snesScreenText(item.ppu))]).toEqual([...item.expected])
    // After the game: the code with the first pad with a team (pad 3 here), sfpj put back, then Intermission;
    // nothing before the game is over or in a shootout.
    const after = run(base + 23, 0, (cpu) => {
      cpu.setWord(0x0ac6 + shift, 0xfffe)
      cpu.setWord(0x1c84 + shift + 4, 2)
    })
    expect([after.calls, after.pads, after.cpu.word(0x0ac6 + shift), after.went]).toEqual([['setup', 'exit'], [4], 0xfffe, 3])
    expect([...boxScoreFromText(snesScreenText(after.ppu))]).toEqual([...after.expected])
    expect(run(base + 23, 0, () => {}).pads).toEqual([0])
    for (const skip of ['period', 'shootout'] as const) {
      const none = run(base + 23, 0, (cpu) => (skip === 'period' ? cpu.setWord(0x1630 + shift, 3) : cpu.setWord(0x1d81 + shift, 1)))
      expect([none.calls, none.went], skip).toEqual([[], 3])
    }
    // The earlier version (no item) is offered NOSE4Web's; the after setting's own off keeps the item; off as it was.
    const older = on.bytes.slice()
    for (let i = 0xf8000; i < 0x100000; i++) older[i] = rom.bytes[i]
    older.fill(0xff, at, at + 300)
    const olderState = detectSnesHacks(older)
    expect([olderState.choices.boxScoreQr, olderState.choices.boxScoreQrAfter, olderState.vaultVersions?.includes('boxScoreQr')]).toEqual([true, false, true])
    const current = applySnesHacks({ ...on, bytes: older }, { boxScoreQr: true }, true)
    expect(detectSnesHacks(current.bytes).vaultVersions?.includes('boxScoreQr')).toBe(false)
    const afterOff = applySnesHacks(on, { boxScoreQrAfter: false })
    expect([detectSnesHacks(afterOff.bytes).choices.boxScoreQr, detectSnesHacks(afterOff.bytes).choices.boxScoreQrAfter]).toEqual([true, false])
    const off = applySnesHacks(on, { boxScoreQr: false, boxScoreQrAfter: false })
    const was = rom.bytes.slice()
    if (off.bytes.length > was.length) was[0x7fd7] = off.bytes[0x7fd7]
    expect(Buffer.compare(off.bytes.subarray(0, was.length), was)).toBe(0)
  }, 120000)

  it('does nothing without X, before the game is over or on a highlight', () => {
    for (const change of ['noX', 'period', 'highlight'] as const) {
      const { cpu, ppu, hooks, calls, start } = snesGame(0, {}, [change === 'noX' ? 0x4000 : 0x0040])
      if (change === 'period') cpu.setWord(0x1630, 2)
      if (change === 'highlight') cpu.setWord(0x15d4, 0x0010)
      cpu.run(start, hooks)
      expect(calls, change).toEqual(['processInput'])
      expect(ppu.cgram.every((c) => c === 0), change).toBe(true)
    }
  })
})

// The hacked ROM with a call to the hook's target (or `target`) at its end, and the game's routines played by the test.
function installed(bytes: Uint8Array, extras: BoxExtras, site: GenesisQrSite = NHL94_QR, call?: number, stubs?: Record<number, (cpu: M68k) => void>) {
  const target = call ?? genesisQrTarget(bytes, site)
  if (typeof target !== 'number') throw new Error('no box-score code')
  const rom = new Uint8Array(bytes.length + 16).fill(0xff)
  rom.set(bytes)
  const at = bytes.length
  rom.set([0x4e, 0xb9, target >>> 24, (target >> 16) & 0xff, (target >> 8) & 0xff, target & 0xff, 0x4e, 0x75], at)
  const g = site.game
  const game = makeGame({ rom, spec: genesisBoxSpec(g.game, BOX_CAPACITY, extras), routines: { joy: g.joy, wait: g.wait, black: g.black, exit: g.exit }, game: g, stubs })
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
    // The code's room blank again: the whole ROM as it was but for the giveaways option's own changes.
    const giveawaysOnly = applyNhl95Hacks(rom, { ...without.choices, giveaways: true })
    const offGiveaways = applyNhl95Hacks(giveawaysOnly, { ...without.choices, giveaways: false })
    expect(changedOffsets(offGiveaways.bytes, off.bytes)).toEqual([])
  })

  // The STATS tab's lists (StatsMenus $7F48A + 0 regular, $74 playoffs, $F0 season games) and the code's places.
  const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0
  const STATS = 0x7f48a
  const menuBase95 = (b: Uint8Array) => u32(b, 0x7e7aa) - 4
  const listEnd = (b: Uint8Array, at: number) => at + Buffer.from(b.subarray(at, at + 0x200)).indexOf(Buffer.from('0004ff00', 'hex'))

  it.each(NHL95_ROMS)('%s: QR CODE last on the STATS tab at the end of the game, and the code after the game', (name) => {
    const rom = openRom(new Uint8Array(readFileSync(path(name))))
    const without = detectNhl95Hacks(rom.bytes).choices
    const on = openRom(buildRom(applyNhl95Hacks(rom, { ...without, boxScoreQr: true, boxScoreQrAfter: true })))
    expect(detectNhl95Hacks(on.bytes).choices).toEqual({ ...without, boxScoreQr: true, boxScoreQrAfter: true })
    expect(nhl95BoxScoreQrOutdated(on.bytes)).toBe(false)
    const base = menuBase95(on.bytes)
    expect(Buffer.from(on.bytes.subarray(0x7e7a8, 0x7e7b4)).toString('hex')).toBe(`4eb9${(base + 4).toString(16).padStart(8, '0')}4e714e714e75`)
    expect(Buffer.from(on.bytes.subarray(0x9fe2, 0x9fe8)).toString('hex')).toBe(`4eb9${(base + 8).toString(16).padStart(8, '0')}`)
    // The copies: each list as it was, then QR CODE (to the code's start), then the end.
    const copies = [0, 1, 2].map((i) => u32(on.bytes, base + 0xb6 + 4 * i))
    ;[0, 0x74, 0xf0].forEach((offset, i) => {
      const items = rom.bytes.subarray(STATS + offset, listEnd(rom.bytes, STATS + offset))
      const copy = copies[i]
      expect(Buffer.from(on.bytes.subarray(copy, copy + items.length))).toEqual(Buffer.from(items))
      const item = on.bytes.subarray(copy + items.length, copy + items.length + 0x16 + 4)
      expect(Buffer.from(item.subarray(0, 0x12)).toString('latin1')).toBe('\0\x12    QR CODE     ')
      expect(u32(item, 0x12)).toBe(base)
      expect(Buffer.from(item.subarray(0x16)).toString('hex')).toBe('0004ff00')
    })
    // SetStatsMenuItems' step: menulist StatsMenus always; at gsp 4 the offset leads to the copy.
    for (const [gsp, offset, wanted] of [
      [4, 0, copies[0] - STATS],
      [4, 0x74, copies[1] - STATS],
      [4, 0xf0, copies[2] - STATS],
      [4, 0x66, 0x66],
      [3, 0, 0],
      [3, 0xf0, 0xf0],
    ]) {
      const { cpu, at } = installed(on.bytes, {}, NHL95_QR, base + 4)
      cpu.write(0xffc020, 2, gsp)
      cpu.write(0xffcaea, 4, offset)
      cpu.d[0] = 0x1111
      cpu.call(at)
      expect([cpu.read(0xffcae2, 4), cpu.read(0xffcaea, 4), cpu.d[0]]).toEqual([STATS, wanted >>> 0, 0x1111])
    }
    // The menu item: the stats screens' start, the code, then ExitStatsScreen.
    let setups = 0
    const item = installed(on.bytes, {}, NHL95_QR, base, { [0x9c5b8]: () => void setups++ })
    item.presses.push(0x10)
    const expected = collectBoxScore(item.spec, item.checksum, (a) => item.cpu.read(a, 1))
    item.cpu.call(item.at)
    expect([setups, item.exited()]).toEqual([1, 1])
    expect([...boxScoreFromText(screenText(item.vdp))]).toEqual([...expected])
    // After the game: UpdateRecords, then the code with sflags12 bit 0 set (any pad), then black, everything kept;
    // nothing in a shootout-only game or Practice Mode.
    for (const skip of ['none', 'shootout', 'practice'] as const) {
      let updates = 0
      const seen: number[] = []
      const after = installed(on.bytes, {}, NHL95_QR, base + 8, {
        [0x9c01a]: () => void updates++,
        [0x9c5b8]: (c) => void seen.push(c.read(0xffbf0e, 1)),
      })
      if (skip === 'shootout') after.cpu.write(0xffbf00, 1, 1)
      if (skip === 'practice') after.cpu.write(0xffbf06, 1, 0x80)
      after.cpu.write(0xffac16, 2, 0x1234)
      after.cpu.write(0xffbf0e, 1, 0x40)
      after.cpu.d[3] = 0x5678
      const sp = after.cpu.a[7]
      after.presses.push(0x20)
      const wantedText = collectBoxScore(after.spec, after.checksum, (a) => after.cpu.read(a, 1))
      after.cpu.call(after.at)
      expect(updates, skip).toBe(1)
      expect(seen, skip).toEqual(skip === 'none' ? [0x41] : [])
      expect([after.cpu.read(0xffac16, 2), after.cpu.read(0xffbf0e, 1), after.cpu.d[3], after.cpu.a[7], after.exited()]).toEqual([0x1234, 0x40, 0x5678, sp, 0])
      if (skip === 'none') expect([...boxScoreFromText(screenText(after.vdp))]).toEqual([...wantedText])
    }
    // Off: the ROM as it was (any growth blank); the after setting's own off keeps the item.
    const afterOff = applyNhl95Hacks(on, { ...without, boxScoreQr: true, boxScoreQrAfter: false })
    expect(detectNhl95Hacks(afterOff.bytes).choices).toEqual({ ...without, boxScoreQr: true })
    expect(menuBase95(afterOff.bytes)).toBe(base)
    const off = applyNhl95Hacks(on, { ...without, boxScoreQr: false, boxScoreQrAfter: true })
    expect(detectNhl95Hacks(off.bytes).choices).toEqual(without)
    expect(changedOffsets(rom.bytes, off.bytes)).toEqual([])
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
    // The code's room blank again: the whole ROM as it was (any growth left blank).
    expect(changedOffsets(rom.bytes, off.bytes)).toEqual([])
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

  // The end-of-game menus' item lists (Intermission's list of lists, regular games then playoffs) and the code's.
  const u32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0
  const LISTS = [
    [0x131dc, 0x19d60],
    [0x131f0, 0x19e74],
  ]
  const listEnd = (b: Uint8Array, at: number) => at + Buffer.from(b.subarray(at, at + 0x200)).indexOf(Buffer.from('0004ff00', 'hex'))
  const menuBase = (b: Uint8Array) => {
    const list = u32(b, LISTS[0][0])
    return u32(b, listEnd(b, list) - 4)
  }
  const SETUP = 0x9bd8
  const UPDATE_RECORDS = 0xf9cde

  it('puts QR Code last in both end-of-game menus, which shows the code from the stats screens\' start', () => {
    const rom = open()
    const without = detectHacks(rom.bytes).choices
    const on = openRom(buildRom(applyHacks(rom, { ...without, boxScoreQr: true })))
    expect(boxScoreQrOutdated(on.bytes)).toBe(false)
    const base = menuBase(on.bytes)
    for (const [pointer, original] of LISTS) {
      const list = u32(on.bytes, pointer)
      expect(list).not.toBe(original)
      const items = rom.bytes.subarray(original, listEnd(rom.bytes, original))
      expect(Buffer.from(on.bytes.subarray(list, list + items.length))).toEqual(Buffer.from(items))
      const item = on.bytes.subarray(list + items.length, list + items.length + 0x18 + 4)
      expect(Buffer.from(item.subarray(0, 2)).toString('hex')).toBe('0014')
      expect(Buffer.from(item.subarray(2, 0x14)).toString('latin1')).toBe('     QR Code      ')
      expect(u32(item, 0x14)).toBe(base)
      expect(Buffer.from(item.subarray(0x18)).toString('hex')).toBe('0004ff00')
    }
    expect(Buffer.from(on.bytes.subarray(base, base + 8)).toString('hex')).toBe('6000000660000018')
    // Only "QR code after the game" uses UpdateRecords' call.
    expect(Buffer.from(on.bytes.subarray(0x130f6, 0x130fc)).toString('hex')).toBe('4eb9000f9cde')
    let setups = 0
    const { cpu, vdp, spec, presses, exited, at, checksum } = installed(on.bytes, {}, NHL94_QR, base, {
      [SETUP]: (c) => {
        expect([c.d[0], c.d[1]]).toEqual([0xd, 0x16])
        setups++
      },
    })
    presses.push(0x10)
    const expected = collectBoxScore(spec, checksum, (a) => cpu.read(a, 1))
    cpu.call(at)
    expect([setups, exited()]).toEqual([1, 1])
    expect([...boxScoreFromText(screenText(vdp))]).toEqual([...expected])
    // Off: every byte back.
    const off = applyHacks(on, { ...detectHacks(on.bytes).choices, boxScoreQr: false })
    expect(detectHacks(off.bytes).choices).toEqual(without)
    expect(changedOffsets(rom.bytes, off.bytes)).toEqual([])
  })

  it('with "QR code after the game" on, shows it after UpdateRecords at the end of the game, not after a Shootout mode game', () => {
    const rom = open()
    const without = detectHacks(rom.bytes).choices
    // Not without the QR code.
    expect(detectHacks(applyHacks(rom, { ...without, boxScoreQrAfter: true }).bytes).choices).toEqual(without)
    const on = openRom(buildRom(applyHacks(rom, { ...without, boxScoreQr: true, boxScoreQrAfter: true })))
    expect(detectHacks(on.bytes).choices).toEqual({ ...without, boxScoreQr: true, boxScoreQrAfter: true })
    const base = menuBase(on.bytes)
    expect(u32(on.bytes, 0x130f8)).toBe(base + 4)
    for (const shootout of [false, true]) {
      let setups = 0
      let updates = 0
      const { cpu, vdp, spec, presses, exited, at, checksum } = installed(on.bytes, {}, NHL94_QR, base + 4, {
        [SETUP]: () => void setups++,
        [UPDATE_RECORDS]: () => void updates++,
      })
      if (shootout) cpu.write(0xffc2fa, 1, 1)
      presses.push(0x40)
      cpu.d[2] = 0x1234
      cpu.a[2] = 0xffc6ce
      const sp = cpu.a[7]
      const expected = collectBoxScore(spec, checksum, (a) => cpu.read(a, 1))
      cpu.call(at)
      expect([updates, setups, exited()]).toEqual(shootout ? [1, 0, 0] : [1, 1, 1])
      expect([cpu.d[2], cpu.a[2], cpu.a[7]]).toEqual([0x1234, 0xffc6ce, sp])
      if (!shootout) expect([...boxScoreFromText(screenText(vdp))]).toEqual([...expected])
    }
    // Its own off leaves the menu item; the QR code's off takes both out.
    const afterOff = applyHacks(on, { ...without, boxScoreQr: true, boxScoreQrAfter: false })
    expect(detectHacks(afterOff.bytes).choices).toEqual({ ...without, boxScoreQr: true })
    expect(Buffer.from(afterOff.bytes.subarray(0x130f6, 0x130fc)).toString('hex')).toBe('4eb9000f9cde')
    expect(menuBase(afterOff.bytes)).toBe(menuBase(on.bytes))
    const off = applyHacks(on, { ...without, boxScoreQr: false, boxScoreQrAfter: true })
    expect(detectHacks(off.bytes).choices).toEqual(without)
    expect(changedOffsets(rom.bytes, off.bytes)).toEqual([])
  })

  it('knows the first version (highlight test on the wrong byte, no menu item) and puts in the current one', () => {
    const rom = open()
    const without = detectHacks(rom.bytes).choices
    const on = openRom(buildRom(applyHacks(rom, { ...without, boxScoreQr: true })))
    // The first version: the code's highlight test reads gmode's second byte, and the menus are the game's own.
    const first = on.bytes.slice()
    const base = menuBase(first)
    for (const [pointer, original] of LISTS) first.set([original >>> 24, (original >> 16) & 0xff, (original >> 8) & 0xff, original & 0xff], pointer)
    first.fill(0xff, base, listEnd(first, listEnd(first, base + 0x44) + 4) + 4)
    const code = genesisQrTarget(first, NHL94_QR) as number
    expect(first[code + 0x23]).toBe(0)
    first[code + 0x23] = 1
    const firstProject = openRom(first)
    expect(detectHacks(first).choices).toEqual({ ...without, boxScoreQr: true })
    expect(boxScoreQrOutdated(first)).toBe(true)
    const current = applyHacks(firstProject, detectHacks(first).choices)
    expect(boxScoreQrOutdated(current.bytes)).toBe(false)
    expect(genesisQrTarget(current.bytes, NHL94_QR)).not.toBeUndefined()
    expect(current.bytes[(genesisQrTarget(current.bytes, NHL94_QR) as number) + 0x23]).toBe(0)
    expect(u32(current.bytes, LISTS[0][0])).not.toBe(LISTS[0][1])
    // Off from the first version: the game's own again.
    const off = applyHacks(firstProject, { ...without, boxScoreQr: false })
    expect(changedOffsets(rom.bytes, off.bytes)).toEqual([])
  })
})
