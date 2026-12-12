// The box-score QR code in the ROM (see boxscore.ts for what it holds): the tables the games' own code uses, and the
// 68000 code of NHL 94 and NHL '95 (docs/asm/boxqr68k.asm). The code makes a version 21-M code, mask 0: the box
// score packed at the end of a 1,156-byte buffer, then the data codewords from its start (alphanumeric mode,
// BOX_PREFIX and base45), then each block's error correction; then draws it. The drawing walks a table made here: for
// each of the code's tiles, each module it shows, where that module's bit is in the buffer (or that it is fixed
// black or white). A 4-bit tile shows four tiles of the code, one in each bit of its pixels, each shown through its
// own palette line (black where its bit is set), so the 676 tiles of a 26 x 26 code take 169 in VRAM.

import { BOX_GAME_CODE, boxBytesFor, TAG, type BoxSection, type BoxSpec } from './boxscore'
import { alnumCapacity, blockCount, dataCodewords, eccPerBlock, GF_EXP, GF_LOG, maskBit, qrLayout, rawDataModules, rsGenerator } from './qr'

export const QR_VERSION = 21
export const QR_ECL = 'M' as const
export const QR_MASK = 0
export const BOX_CAPACITY = boxBytesFor(alnumCapacity(QR_VERSION, QR_ECL))
const SIZE = 17 + 4 * QR_VERSION
const DATA = dataCodewords(QR_VERSION, QR_ECL)
const ECC = eccPerBlock(QR_VERSION, QR_ECL)
const BLOCKS = blockCount(QR_VERSION, QR_ECL)
const RAW = Math.floor(rawDataModules(QR_VERSION) / 8)
// The buffer: the codewords; the box score packed at its end first.
export const QR_BUFFER = RAW
export const QR_PAYLOAD_AT = RAW - BOX_CAPACITY
// Tiles: the code's 26 x 26 (4 x 4 modules each; modules past 100 white), four to a VRAM tile.
export const QR_CELLS = 26
export const QR_HALF = QR_CELLS / 2
export const QR_TILES = QR_HALF * QR_HALF
// The screen's 28 x 28 cells: a white cell around the code's.
export const QR_SCREEN = QR_CELLS + 2
export const RENDER_FIXED_WHITE = 0x8000
export const RENDER_FIXED_BLACK = 0x8001
export const RENDER_MASKED = 0x4000

if (RAW % BLOCKS !== 0 || DATA !== (RAW / BLOCKS - ECC) * BLOCKS) throw new Error('the code tables need blocks of one length')
// Reading byte r of the box score, the writing is at most 12 + 1.5 r bytes in (header, prefix, 3 characters a 2
// bytes): behind QR_PAYLOAD_AT + r while r < (QR_PAYLOAD_AT - 12) * 2.
if (12 + 0.5 * BOX_CAPACITY >= QR_PAYLOAD_AT) throw new Error('the codewords would overtake the box score')

export const gfExp = () => Uint8Array.from(GF_EXP)
export const gfLog = () => Uint8Array.from(GF_LOG)
// The generator's coefficients (as rsRemainder uses them), as logs: none is 0.
export function generatorLogs(): Uint8Array {
  const generator = rsGenerator(ECC)
  if (generator.some((g) => g === 0)) throw new Error('a generator coefficient is 0')
  return Uint8Array.from(generator, (g) => GF_LOG[g])
}

// Where codeword `index` of the code (interleaved) is in the buffer: data codewords block by block, then each
// block's error correction after them.
function bufferOffset(index: number): number {
  const perBlock = DATA / BLOCKS
  if (index < DATA) return (index % BLOCKS) * perBlock + Math.floor(index / BLOCKS)
  const e = index - DATA
  return DATA + (e % BLOCKS) * ECC + Math.floor(e / BLOCKS)
}

// For module (x, y): RENDER_FIXED_* or the bit (buffer offset x 8 + bit number from the right), RENDER_MASKED where
// the mask turns it over.
let moduleEntries: Uint16Array | undefined
function entries(): Uint16Array {
  if (moduleEntries) return moduleEntries
  const layout = qrLayout(QR_VERSION, QR_ECL, QR_MASK)
  const out = new Uint16Array(SIZE * SIZE)
  for (let i = 0; i < out.length; i++) if (layout.fixed[i]) out[i] = layout.dark[i] ? RENDER_FIXED_BLACK : RENDER_FIXED_WHITE
  layout.order.forEach((at, i) => {
    const x = at % SIZE
    const y = Math.floor(at / SIZE)
    const masked = maskBit(QR_MASK, x, y)
    if (i >= RAW * 8) out[at] = masked ? RENDER_FIXED_BLACK : RENDER_FIXED_WHITE
    else out[at] = (bufferOffset(i >> 3) * 8 + (7 - (i & 7))) | (masked ? RENDER_MASKED : 0)
  })
  return (moduleEntries = out)
}

// The render table: for each VRAM tile u (0-168), each module row (4), each module column (4), each of its four
// code tiles k (quadrant k: k & 1 right, k & 2 lower): the module's entry.
export function renderTable(): Uint16Array {
  const all = entries()
  const out = new Uint16Array(QR_TILES * 64)
  let n = 0
  for (let u = 0; u < QR_TILES; u++) {
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        for (let k = 0; k < 4; k++) {
          const x = ((u % QR_HALF) + (k & 1 ? QR_HALF : 0)) * 4 + col
          const y = (Math.floor(u / QR_HALF) + (k & 2 ? QR_HALF : 0)) * 4 + row
          out[n++] = x < SIZE && y < SIZE ? all[y * SIZE + x] : RENDER_FIXED_WHITE
        }
      }
    }
  }
  return out
}

// The screen's 28 x 28 cells: the VRAM tile (an index into the tile list, QR_TILES the blank one) and palette line.
export function screenCells(): { tile: number; line: number }[] {
  const out: { tile: number; line: number }[] = []
  for (let r = 0; r < QR_SCREEN; r++) {
    for (let c = 0; c < QR_SCREEN; c++) {
      const qr = r - 1
      const qc = c - 1
      if (qr < 0 || qc < 0 || qr >= QR_CELLS || qc >= QR_CELLS) out.push({ tile: QR_TILES, line: 0 })
      else out.push({ tile: (qr % QR_HALF) * QR_HALF + (qc % QR_HALF), line: (qc >= QR_HALF ? 1 : 0) | (qr >= QR_HALF ? 2 : 0) })
    }
  }
  return out
}

// The sections as the games' code reads them: 14-byte records (type 1 fixed, 2 a log counted in bytes, 3 in
// entries; the tag; bytes a team or an entry; at most; two addresses), then a 0. Words high byte first for the 68000,
// low first for the 65816.
export function specRecords(spec: BoxSpec, littleEndian: boolean): Uint8Array {
  const out: number[] = []
  const word = (v: number) => (littleEndian ? out.push(v & 0xff, (v >> 8) & 0xff) : out.push((v >> 8) & 0xff, v & 0xff))
  const long = (v: number) => (littleEndian ? out.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff) : out.push((v >>> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff))
  for (const s of spec.sections as BoxSection[]) {
    if (s.kind === 'fixed') {
      out.push(1, TAG[s.tag])
      word(s.length)
      word(0)
      long(s.home)
      long(s.away)
    } else {
      out.push(s.countIsEntries ? 3 : 2, TAG[s.tag])
      word(s.entry)
      word(s.most)
      long(s.count)
      long(s.data)
    }
  }
  out.push(0, 0)
  return Uint8Array.from(out)
}

// ------------------------------------------------------------------------------------------------- 68000

const hex = (text: string) => Uint8Array.from(text.replace(/\s/g, '').match(/../g)!.map((pair) => parseInt(pair, 16)))
// docs/asm/boxqr68k.asm, assembled; Params follows it (BOXQR68K_PARAMS bytes on).
export const BOXQR68K = hex(`
207A04EE4E900801000567264A476622207A04D60C5000046618207A04D0082800040001660C6100001A588F207A04C64ED041FA04B04A68004C6704080300074E7548E7FFFE4DFA049C2A6E0000206E
00144E904DFA048E6100003A6100017661000290610002F6206E00184E90206E000C4E904DFA046E024100F067EA206E001C43ED0484701F20D951C8FFFC4CDF7FFF4E7549ED01D818FC004218FC0053
18FC00017C00302E004A61000106307C018E1018610000FC1010610000F6206E00241010610000EC206E00281010610000E2266E002C101367000094610000C20C000001662C342B00023602D6433003
5640D040B0416E00006E61000084206B00066100008C206B000A61000084600000560C4100086D00004E206B000670003010342B00020C130003670280C2B06B00046304302B00047800380151443A02
DA4588C5B044630230043800C0C23400360052436100002A100461000056206B000A6100002C47EB000E6000FF6A4A466704421C18C6200C908D044001D84E75102B0001612C3003E048612610036022
3A02670A53451018611851CDFFFA4E75220C928D044101D84441D26E004859414E754A00661052460C4600FF6606421C18C67C004E754A466706421C18C67C0018C04E75360047ED01D8284D78007A00
7E007CFF70027204610000DE3003E248C0FC0003080300006702544006400009720B610000C445FA00E07000101A6B06610000A260F40C4300026D327000101BE148101B554380FC002D2F0048406100
0084201F02800000FFFF80FC002D2F00484061000070201F6100006A60C84A4367167000101B80FC002D2F00484061000054201F6100004E4A466B083006720661000056323C165092470C4100046F02
72044A41670670006100003E3204670A44415041700061000030103C00EC220C928D0C4102CA6C0A18C00A0000FD524160F04E754A466A043C004E753206C2FC002DD0417CFF720B02800000FFFFE3AD
8A80D841DE410C4400086D0A51442405E8AA18C260F04E7517181C0E04200E0B2CFF226E0030246E0034266E0038204D49ED02CA7E1070194234000051C8FFFA7C29720012181414B501760019B43001
300052430C4300196DF2423430004A01671C7400143210007619780018333000D8421A314000BB34300051CBFFEE51CEFFC249EC001A51CFFFAE4E75206E001C43ED0484701F22D851C8FFFC40E746FC
270045F900C00000357C8F020004226E003C266E00403E2E004E5347301B610001067C0376007A0378006100011A884061000114D04088406100010CE548884061000104E74888403004E9488840E18B
860451CDFFD42483248351CEFFC851CFFFBC3013610000C07007429251C8FFFC286E00203413302C0004322C000693C961000068302C000C322C000E6100005C302C0008322C0006226E00446100004C
7000610000844292257C4000001000044292206E001C257CC0000000000472007400303C0EEE030267027000348030C052420C4200106DEA52410C4100046DE0357C8700000446DF4E7576003803E36C
D8442F00D0446130201F78003A02B2FC0000670E0C4400066D080C4400226C023A19348552440C4400286DE052430C43001C6DC84E75EB482F0002800000FFFFE588E448004040004840024000032540
0004201F4E7530196B24340002423FFF7207C242E64A14352000E22A024200010800000E67040A42000130024E75024000014E75`)
export const BOXQR68K_PARAMS = BOXQR68K.length
const PARAMS_SIZE = 80

// What the 68000 code needs of a game and ROM: RAM and routine addresses, and where its tiles go.
export interface GenesisQrGame {
  game: 'nhl94' | 'nhl95'
  buffer: number
  gsp: number
  gmode: number
  joy: number
  exit: number
  black: number
  wait: number
  palette: number
  vdpVars: number
  // 1: the hook also makes the btst #7,d3 it replaces (NHL 94).
  kind: number
  // The VRAM tiles: QR_TILES + 1 (the last blank) from here.
  firstTile: number
}

// Where each game's Player Stats loop reads the pad (the hook), and the routines and RAM the code uses. NHL 94:
// PlayerStatsList's bsr.w getpzjoy / btst #7,d3 at $9508 (MenuWaitVblank $80BA, getpzjoy $A41E, ExitStatsScreen
// $9CD8, forceblack $10F32). NHL '95: its jsr ReadMenuJoy at $9269A (vcountwait $7C6BE, ReadMenuJoy $7A6AA,
// ExitStatsScreen $8546E, forceblack $7A02A). RAM $FFE000-$FFE503 (Match Viewer: unwritten in both games;
// NOSE4Web's own blocks start at $FFE800). VRAM tiles $A0-$149 (Match Viewer: $9F-$258 unused by the stats screens).
export interface GenesisQrSite {
  hook: number
  original: Uint8Array
  game: GenesisQrGame
}
const QR_RAM = 0xffe000
export const NHL94_QR: GenesisQrSite = {
  hook: 0x9508,
  original: hex('61000F14 08030007'),
  game: { game: 'nhl94', buffer: QR_RAM, gsp: 0xffc466, gmode: 0xffc2ea, joy: 0xa41e, exit: 0x9cd8, black: 0x10f32, wait: 0x80ba, palette: 0xffbd28, vdpVars: 0xffb000, kind: 1, firstTile: 0xa0 },
}
export const NHL95_QR: GenesisQrSite = {
  hook: 0x9269a,
  original: hex('4EB9 0007A6AA'),
  game: { game: 'nhl95', buffer: QR_RAM, gsp: 0xffc020, gmode: 0xffbef0, joy: 0x7a6aa, exit: 0x8546e, black: 0x7a02a, wait: 0x7c6be, palette: 0xffb942, vdpVars: 0xffac00, kind: 0, firstTile: 0xa0 },
}

const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => ((rom[at] << 24) | (rom[at + 1] << 16) | (rom[at + 2] << 8) | rom[at + 3]) >>> 0

// Where the hook calls the code, if it does; null if the hook is the game's own; undefined if neither.
export function genesisQrTarget(rom: Uint8Array, site: GenesisQrSite): number | null | undefined {
  if (site.original.every((b, i) => rom[site.hook + i] === b)) return null
  if (u16(rom, site.hook) !== 0x4eb9) return undefined
  for (let o = 6; o < site.original.length; o += 2) if (u16(rom, site.hook + o) !== 0x4e71) return undefined
  const target = u32(rom, site.hook + 2)
  if (target + BOXQR68K_PARAMS > rom.length) return undefined
  return BOXQR68K.every((b, i) => rom[target + i] === b) ? target : undefined
}

// The game's own hook back, and the code's room unused.
export function genesisQrRemove(rom: Uint8Array, site: GenesisQrSite): void {
  const target = genesisQrTarget(rom, site)
  if (target === null || target === undefined) return
  const end = u32(rom, target + BOXQR68K_PARAMS + 60) + QR_TILES * 128
  rom.fill(0xff, target, end)
  rom.set(site.original, site.hook)
}

// Puts the code in (claim finds room, maybe in a larger copy of the ROM) and returns the ROM.
export function genesisQrApply(rom: Uint8Array, site: GenesisQrSite, spec: BoxSpec, claim: (rom: Uint8Array, size: number) => { rom: Uint8Array; at: number }): Uint8Array {
  const size = genesisQrBlob(0, site.game, spec).length
  // A byte more, so the code can start on an even address whatever the room's start.
  const claimed = claim(rom, size + 1)
  const at = claimed.at + (claimed.at & 1)
  const out = claimed.rom
  out.set(genesisQrBlob(at, site.game, spec), at)
  out[site.hook] = 0x4e
  out[site.hook + 1] = 0xb9
  out.set([at >>> 24, (at >> 16) & 0xff, (at >> 8) & 0xff, at & 0xff], site.hook + 2)
  for (let o = 6; o < site.original.length; o += 2) out.set([0x4e, 0x71], site.hook + o)
  return out
}

// The code, its parameters and its tables, to go at ROM address `at` (even).
export function genesisQrBlob(at: number, game: GenesisQrGame, spec: BoxSpec): Uint8Array {
  if (at & 1) throw new Error('the box-score code must start at an even address')
  const parts: [string, Uint8Array][] = []
  const tiles = new Uint8Array(2 * (QR_TILES + 1))
  for (let i = 0; i <= QR_TILES; i++) {
    tiles[2 * i] = (game.firstTile + i) >> 8
    tiles[2 * i + 1] = (game.firstTile + i) & 0xff
  }
  // Plane B's cells, 28 x 28 (Genesis: palette line in bits 13-14).
  const map = new Uint8Array(2 * QR_SCREEN * QR_SCREEN)
  screenCells().forEach((cell, i) => {
    const w = (cell.line << 13) | (game.firstTile + cell.tile)
    map[2 * i] = w >> 8
    map[2 * i + 1] = w & 0xff
  })
  const render = renderTable()
  const renderBytes = new Uint8Array(render.length * 2)
  render.forEach((w, i) => {
    renderBytes[2 * i] = w >> 8
    renderBytes[2 * i + 1] = w & 0xff
  })
  const even = (b: Uint8Array) => (b.length & 1 ? Uint8Array.from([...b, 0]) : b)
  parts.push(['spec', even(specRecords(spec, false))], ['exp', gfExp()], ['log', gfLog()], ['gen', even(generatorLogs())], ['tiles', tiles], ['map', map], ['render', renderBytes])
  const where: Record<string, number> = {}
  let offset = BOXQR68K.length + PARAMS_SIZE
  for (const [name, bytes] of parts) {
    where[name] = at + offset
    offset += bytes.length
  }
  const blob = new Uint8Array(offset)
  blob.set(BOXQR68K, 0)
  const p = new DataView(blob.buffer, BOXQR68K_PARAMS, PARAMS_SIZE)
  const longs: [number, number][] = [
    [0, game.buffer], [4, game.gsp], [8, game.gmode], [12, game.joy], [16, game.exit], [20, game.black], [24, game.wait], [28, game.palette],
    [32, game.vdpVars], [36, spec.homeTeam], [40, spec.awayTeam], [44, where.spec], [48, where.exp], [52, where.log], [56, where.gen],
    [60, where.render], [64, where.tiles], [68, where.map],
  ]
  for (const [o, v] of longs) p.setUint32(o, v >>> 0)
  p.setUint16(72, spec.capacity)
  p.setUint16(74, BOX_GAME_CODE[game.game])
  p.setUint16(76, game.kind)
  p.setUint16(78, QR_TILES)
  offset = BOXQR68K.length + PARAMS_SIZE
  for (const [, bytes] of parts) {
    blob.set(bytes, offset)
    offset += bytes.length
  }
  return blob
}
