// The box-score QR code in the ROM (see boxscore.ts for what it holds): the tables the games' own code uses, and the
// 68000 code of NHL 94 and NHL '95 (docs/asm/boxqr68k.asm). The code makes a version 21-M code, mask 0: the box
// score packed at the end of a 1,156-byte buffer, then the data codewords from its start (alphanumeric mode,
// BOX_PREFIX and base45), then each block's error correction; then draws it. The drawing walks a table made here: for
// each of the code's tiles, each module it shows, where that module's bit is in the buffer (or that it is fixed
// black or white). A 4-bit tile shows four tiles of the code, one in each bit of its pixels, each shown through its
// own palette line (black where its bit is set), so the 676 tiles of a 26 x 26 code take 169 in VRAM.

import { BOX_GAME_CODE, boxBytesFor, TAG, type BoxExtras, type BoxSection, type BoxSpec } from './boxscore'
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
207A04EE4E900801000567264A476622207A04D60C5000046618207A04D0082800040000660C6100001A588F207A04C64ED041FA04B04A68004C6704080300074E7548E7FFFE4DFA049C2A6E0000206E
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
// The first version (2026-12-12) tested bit 4 of gmode's second byte for a highlight, where the game keeps it in the
// first; it is recognised, as on and earlier.
const HIGHLIGHT_TEST_AT = 0x22
export const BOXQR68K_V1 = BOXQR68K.slice()
BOXQR68K_V1[HIGHLIGHT_TEST_AT + 1] = 1
// The code that shows the box score (ShowCode), for the end-of-game menu's QR Code item.
export const BOXQR68K_SHOW = 0x42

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
// NHL 94's from $FFE240, past smozROM's plus-minus log (14 bytes a goal from $FFDEF6; the scoring summary stops at 60
// goals, so it ends by $FFE23E): at $FFE000 the code wiped the log of a game's 20th goal on (the review of
// 2026-12-15). To $FFE743. A ROM made before keeps working and is offered the current version.
export const NHL94_QR_RAM = 0xffe240
export const NHL94_QR: GenesisQrSite = {
  hook: 0x9508,
  original: hex('61000F14 08030007'),
  game: { game: 'nhl94', buffer: NHL94_QR_RAM, gsp: 0xffc466, gmode: 0xffc2ea, joy: 0xa41e, exit: 0x9cd8, black: 0x10f32, wait: 0x80ba, palette: 0xffbd28, vdpVars: 0xffb000, kind: 1, firstTile: 0xa0 },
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
  return [BOXQR68K, BOXQR68K_V1].some((code) => code.every((b, i) => rom[target + i] === b)) ? target : undefined
}

// Whether the code is the first version's, or its RAM is not this game's now.
export function genesisQrEarlier(rom: Uint8Array, site: GenesisQrSite): boolean {
  const target = genesisQrTarget(rom, site)
  if (typeof target !== 'number') return false
  if (BOXQR68K_V1.every((b, i) => rom[target + i] === b)) return true
  return target + BOXQR68K_PARAMS + 4 <= rom.length && u32(rom, target + BOXQR68K_PARAMS) !== site.game.buffer
}

// A Genesis menu item list at `at` (NHL 94's and '95's menus): control strings (a length word of 4 or 6, then $FE
// and its values), then items (a length word `item`, the text, a long routine), ended by 0004 FF00. Its control
// strings and items without the end, or null if it is not one or has more than `most` items.
export const MENU_LIST_END = Uint8Array.from([0x00, 0x04, 0xff, 0x00])
export function genesisMenuList(rom: Uint8Array, at: number, item: number, most: number): Uint8Array | null {
  let p = at
  while (p + 4 <= rom.length && (u16(rom, p) === 4 || u16(rom, p) === 6) && rom[p + 2] === 0xfe) p += u16(rom, p)
  if (p === at) return null
  let items = 0
  while (p + item + 4 <= rom.length && u16(rom, p) === item) {
    p += item + 4
    items++
  }
  return items <= most && MENU_LIST_END.every((b, i) => rom[p + i] === b) ? rom.slice(at, p) : null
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

// ------------------------------------------------------------------------------------------------- 65816

// docs/asm/boxqr65816.asm, assembled at $80:8000; SNES_WORDS are the offsets of the words that are addresses in it
// ($8000 on), SNES_BANKS of their banks ($80), found by assembling it at $81:8123 too.
export const BOXQR65816 = hex(`
5C0000005C0000005C0000005C0000005C0000005C0000005C00000000000000000000000000000000000000000000000000000000000000000000002200808008C23048DA7B186F1E8080AABF000000
2F2C8080F02FAF1C8080AABF000000C90400D021AF2E8080AABF000000291000D013FA682822898080C23068E22068C2205C188080FA68286B08C2308B22108080C230F47F7FABAB20CB8020F18220AB
84205985AB8B221480802204808022088080220C8080C2307B186F1E8080AABF00000029C0D0F0E2AB286BA958298D002D9C022DA9420020E082A9530020E082A9010020E082AF2A808020B382AFDFFF
0020B382AFDEFF0020B382AF2080808D0A2DAF2280808D0C2D20898220B382AF2480808D0A2DAF2680808D0C2D20898220B3829C042DAE042DBFC1E58029FF00D0034C4B828D102D20A2828D282DAE04
2DAD102DC90100D048BFC3E5808D062D0A8D082D186903000ACD282DF00590034C3E82205B82AE042DBFC7E5808D0A2DBFC9E5808D0C2D207282AE042DBFCBE5808D0A2DBFCDE5808D0C2D2072824C3E
82AD282DC90800B0034C3E82BFC7E5808D0A2DBFC9E5808D0C2D2090828D0E2DAE042DBFC3E5808D062DAD102DC90300F015AD0E2DA00000CD062D900738ED062DC880F48C0E2DAE042DBFC5E580CD0E
2DB0038D0E2DAD062D0A8D082DAD282D38E90800A00000CD082D900738ED082DC880F4CC0E2DB0038C0E2DA90000AC0E2DF007186D062D88D0F98D062D1A8D082D205B82AD0E2D20B382AE042DBFCBE5
808D0A2DBFCDE5808D0C2D207282AD042D18690E008D042D4C2681AD022DF00320D482AD002D38E9582960AE042DBFC2E58020B382AD082DEB20B382AD082D4CB382AD062DF0118D102D20898220B382
EE0A2DCE102DD0F26020908229FF0060AC0A2D8BE220AD0C2D48ABC220B90000AB60AF2880801869582938ED002D38E904006029FF00D00FEE022DAD022DC9FF00D00320D4826048AD022DF00320D482
684CE082A9000020E082AD022D9C022DDAAE002DE2209D0000C220E88E002DFA608D142DA958298D122DA980278D002D9C182D9C1A2D9C1C2DA9FFFF8D162DA90200A00400205884AD142D4A8D102D0A
186D102D8D102DAD142D290100F00AAD102D186902008D102DAD102D18690900A00B00205884A20000BFA1848029FF00C9FF00F008DA202684FAE880ECAD142DC90200902DAE122DBD0000EBE8E88E12
2DCE142DCE142D20048448AD102D2026846820048448AD102D2026846820268480CBAD142DF017AE122DBD000029FF0020048448AD102D20268468202684AD162D3006A00600205884A9501638ED1C2D
C905009003A90400A8F006A90000205884AD1A2DF00EA9080038ED1A2DA8A90000205884A9EC008D102DAD002DC94A2AB011AD102D20E082AD102D49FD008D102D80E7608F044200E220A92D8F064200
C220EAEAEAEAEAEAEAEAAF1642008D102DAF14420060AE162D10048D162D608D342DAD162D0A0A8D1E2D0A8D202D0A0A186D202D6D1E2D6D162D6D342D48A9FFFF8D162D68A00B008D1E2D8C202DAD20
2DF03D3A8D202DA8AD1E2DC00000F0044A88D0FC2901008D282DAD182D0A0D282D8D182DEE1C2DEE1A2DAD1A2DC90800D0CC9C1A2DAD182D20E0829C182D80BE6017181C0E04200E0B2CFFA980278D12
2DA94A2A8D002DA911008D222DAE002DA01A00E2209E0000E888D0F9C220A92A008D242DAE122DBD0000E88E122DAE002D5D000029FF008D322DA01900E220BD01009D0000E888D0F69E0000C220AD32
2DF03EAABF21898029FF008D262DA00000BBBF218A8029FF00186D262DAABF21878029FF008D1E2D98186D002DAAE220BD00004D1E2D9D0000C220C8C01A00D0D0CE242DD08EAD002D18691A008D002D
CE222DF0034CBD8460E220A9808F152100A9018F0521008F2C2100A9008F0721008F2D21008F2E21008F2F21008F2321008F2421008F2521008F3021008F3121008F0621008F3321008F0D21008F0D21
00A9FF8F0E2100A9008F0E2100A9128F0B2100C220A900208F1621009C302D9C2A2D9C2C2D9C382D9C3A2D9C3C2D9C3E2DA904008D2E2DA0000020D68648980AAABD382D0A0A9D382D68F009BD382D09
03009D382DC8C00400D0DFCE2E2DD0D7AD2C2D0A0AAAE220AD382D9D402DAD3A2D9D412DAD3C2D9D422DAD3E2D9D432DC220EE2C2DAD2C2DC90400D098A20000BD402D8F1821008F182100E8E8E8E8E0
1000D0ECA20200BD402D8F1821008F182100E8E8E8E8E01200D0ECEE2A2DAD2A2DC9A900F0034CC285A21000A900008F182100CAD0F9A900008F162100A20000BF418A808F182100E8E8E00007D0F1E2
20A9008F212100C220A200008A290F008D102D8A4A4A4A4AA8AD102DC00000F0044A88D0FC290100F005A900008003A9FF7FE2208F222100EB8F222100C220E8E04000D0C760AE302DBF419180E8E88E
302D29FFFF30368D1E2D29FF3F4A4A4AAABD80278D102DAD1E2D290700AAAD102DE00000F0044ACAD0FC29010048AD1E2D290040F0056849010060686029010060`)
const SNES_WORDS = [
  0x3d, 0x48, 0x51, 0x57, 0x65, 0x76, 0x82, 0x8e, 0x99, 0x9c, 0x9f, 0xa2, 0xa7, 0xab, 0xaf, 0xb3, 0xbb, 0xd8, 0xde, 0xe4, 0xe7, 0xeb, 0xf2, 0xf9,
  0xfc, 0x103, 0x10a, 0x10d, 0x110, 0x117, 0x11e, 0x121, 0x12a, 0x133, 0x139, 0x14a, 0x161, 0x164, 0x16a, 0x171, 0x178, 0x17e, 0x185, 0x18c, 0x18f,
  0x19a, 0x19d, 0x1a4, 0x1ab, 0x1b4, 0x1db, 0x222, 0x228, 0x22e, 0x235, 0x23c, 0x249, 0x251, 0x25f, 0x263, 0x26a, 0x270, 0x27b, 0x27e, 0x28a, 0x2a3,
  0x2c4, 0x2ce, 0x2d2, 0x2d8, 0x316, 0x344, 0x34a, 0x357, 0x378, 0x37f, 0x383, 0x38a, 0x38e, 0x3a1, 0x3a8, 0x3ac, 0x3b7, 0x3cf, 0x3e2, 0x3f6, 0x499,
  0x505, 0x513, 0x51f, 0x556, 0x5db, 0x667, 0x681, 0x6da,
]
const SNES_BANKS = [
  0x3f, 0x4a, 0x53, 0x59, 0x67, 0x78, 0x84, 0x90, 0xa9, 0xad, 0xb1, 0xb5, 0xbd, 0xe9, 0xfe, 0x105, 0x112, 0x119, 0x12c, 0x14c, 0x16c, 0x173, 0x180,
  0x187, 0x19f, 0x1a6, 0x1b6, 0x1dd, 0x230, 0x237, 0x261, 0x2a5, 0x34c, 0x507, 0x515, 0x521, 0x683, 0x6dc,
]
// The trampolines (jml, 4 bytes each), then Params, then Hook.
const SNES_TRAMPOLINES = ['processInput', 'waitFrame', 'readPads', 'getpzjoy', 'forceblack', 'screenOn', 'exit'] as const
const SNES_PARAMS = 0x1c
export const SNES_HOOK = 0x3c
const SNES_MAP_ROWS = 28

// The game's routines and places the SNES code uses, found by the code around them (the same in every build tried:
// retail, Classic, the 2 MB builds, the SA-1 builds, SDL16).
export interface SnesQrSite {
  // PlayerStatsScreen_loop's jsl ProcessInputWithRepeat (offset in the ROM).
  site: number
  original: Uint8Array
  processInput: number
  readPads: number
  getpzjoy: number
  waitFrame: number
  forceblack: number
  screenOn: number
  exit: number
  d1: number
}

const long = (rom: Uint8Array, at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)
const snesOffset = (address: number) => ((address >> 16) & 0x7f) * 0x8000 + ((address & 0xffff) - 0x8000)
const snesAddress = (offset: number) => ((0x80 | Math.floor(offset / 0x8000)) << 16) | (0x8000 + (offset % 0x8000))

function findAll(rom: Uint8Array, pattern: string): number[] {
  const bytes = pattern.replace(/\s/g, '').match(/../g)!.map((p) => (p === '..' ? -1 : parseInt(p, 16)))
  const out: number[] = []
  for (let at = 0; at + bytes.length <= rom.length; at++) {
    if (rom[at] !== bytes[0]) continue
    if (bytes.every((b, i) => b < 0 || rom[at + i] === b)) out.push(at)
  }
  return out
}

// ReadPads, getpzjoy, ProcessInputWithRepeat, then lda d3 / bit #$1000 / beq / jmp PlayerStatsScreen_exit, bit #$0800
// (up), #$0400 (down), then lda d1 / bit #$0200 (left). Before it, jsl ScreenOn. forceblack from ExitStatsScreen
// (jsl WaitFadeOut / forceblack / SpriteFrameStart / SpriteFrameEnd / setplayercolors / sep #$20 / lda #0 / sta
// BG1SC), and WaitFrame from the jsl BlankScreen in forceblack (BlankScreen starts with jsl WaitFrame). The hook is
// whatever the loop's third jsl calls now, so a ROM with the code in is found too.
export function findSnesQrSite(rom: Uint8Array): SnesQrSite | null {
  const loops = findAll(rom, '22 ...... 22 ...... 22 ...... a5 .. 890010 f003 4c .... 890008 f003 4c .... 890004 f003 4c .... a5 .. 890002')
  if (loops.length !== 1) return null
  const loop = loops[0]
  if (rom[loop - 4] !== 0x22) return null
  const site = loop + 8
  const exits = findAll(rom, '22 ...... 22 ...... 22 ...... 22 ...... 22 ...... e220 a900 8d0721')
  const blacks = [...new Set(exits.map((at) => long(rom, at + 5)))]
  if (blacks.length !== 1) return null
  const forceblack = blacks[0]
  const body = snesOffset(forceblack)
  let blank = -1
  for (let i = body; i < body + 24; i++) if (rom[i] === 0x22 && rom[i + 3] === (forceblack >> 16) && rom[i + 4] === 0x4c) blank = snesOffset(long(rom, i + 1))
  if (blank < 0 || rom[blank] !== 0x22) return null
  const exitWord = rom[loop + 20] | (rom[loop + 21] << 8)
  // With the code in, ProcessInputWithRepeat is its first trampoline's target.
  const called = long(rom, site + 1)
  const code = snesOffset(called) - SNES_HOOK
  const processInput = snesCodeAt(rom, code) ? long(rom, code + 1) : called
  return {
    site,
    original: Uint8Array.of(0x22, processInput & 0xff, (processInput >> 8) & 0xff, processInput >> 16),
    processInput,
    readPads: long(rom, loop + 1),
    getpzjoy: long(rom, loop + 5),
    waitFrame: long(rom, blank + 1),
    forceblack,
    screenOn: long(rom, loop - 3),
    exit: (snesAddress(site) & 0xff0000) | exitWord,
    d1: rom[loop + 39],
  }
}

// Whether the code is at `at` (relocated, its trampolines and Params aside).
function snesCodeAt(rom: Uint8Array, at: number): boolean {
  if (at < 0 || at + BOXQR65816.length > rom.length) return false
  const moved = new Set([...SNES_WORDS.flatMap((w) => [w, w + 1]), ...SNES_BANKS])
  for (let i = SNES_HOOK; i < BOXQR65816.length; i++) if (!moved.has(i) && rom[at + i] !== BOXQR65816[i]) return false
  return true
}

// Where the hook calls the code (its offset), null for the game's own jsl, undefined if neither.
export function snesQrTarget(rom: Uint8Array, site: SnesQrSite): number | null | undefined {
  if (site.original.every((b, i) => rom[site.site + i] === b)) return null
  if (rom[site.site] !== 0x22) return undefined
  const to = snesOffset(long(rom, site.site + 1)) - SNES_HOOK
  if (snesCodeAt(rom, to)) return to
  return undefined
}

// The code and its tables' length, at `at`: the spec's records end with a 0 type.
const SNES_SPEC_AT = BOXQR65816.length + 512 + 256 + 32 + SNES_MAP_ROWS * 64 + QR_TILES * 128
function snesBlobLength(rom: Uint8Array, at: number): number {
  let o = at + SNES_SPEC_AT
  while (o < rom.length && rom[o] !== 0) o += 14
  return o + 2 - at
}

// The SNES's box-score spec's extras for NOSE4Web's counts in this build (shift $6000 in the SA-1 builds).
export function snesQrExtras(shift: number, counts: { giveaways: boolean; blocks: boolean; pimIsChecks: boolean }): BoxExtras {
  const gt = shift ? 0x405500 : 0x7efd10
  const blk = shift ? 0x405600 : 0x7efe40
  return {
    pimIsChecks: counts.pimIsChecks,
    ...(counts.giveaways && { giveaways: { home: gt + 4, away: gt + 4 + 0x34, words: true }, takeaways: { home: gt + 0x6c, away: gt + 0x6c + 0x34, words: true } }),
    ...(counts.blocks && { blocks: { home: blk, away: blk + 0x1a } }),
  }
}

// The code and its tables for ROM offset `at` (all in one bank).
export function snesQrBlob(at: number, site: SnesQrSite, spec: BoxSpec, gsp: number): Uint8Array {
  const address = snesAddress(at)
  const code = BOXQR65816.slice()
  for (const w of SNES_WORDS) {
    const v = (code[w] | (code[w + 1] << 8)) + (address & 0xffff) - 0x8000
    code[w] = v & 0xff
    code[w + 1] = (v >> 8) & 0xff
  }
  for (const b of SNES_BANKS) code[b] = address >> 16
  SNES_TRAMPOLINES.forEach((name, i) => code.set([site[name] & 0xff, (site[name] >> 8) & 0xff, site[name] >> 16], 4 * i + 1))
  const p = new DataView(code.buffer, SNES_PARAMS, 32)
  p.setUint16(0, gsp, true)
  p.setUint16(2, site.d1, true)
  p.setUint32(4, spec.homeTeam, true)
  p.setUint32(8, spec.awayTeam, true)
  p.setUint16(12, spec.capacity, true)
  p.setUint16(14, BOX_GAME_CODE.snes, true)
  p.setUint16(16, 0x0040, true)
  // gmode: bit $10 while a highlight's stats are in RAM (Match Viewer).
  p.setUint16(18, gsp - 0x1630 + 0x15d4, true)
  const gen = new Uint8Array(32)
  gen.set(generatorLogs())
  // BG1's map: 28 rows of 32 cells, the code's 28 x 28 from column 2; palette in bits 10-12.
  const map = new Uint8Array(SNES_MAP_ROWS * 64)
  for (let r = 0; r < SNES_MAP_ROWS; r++) {
    for (let c = 0; c < 32; c++) {
      const cell = c >= 2 && c < 2 + QR_SCREEN ? screenCells()[r * QR_SCREEN + c - 2] : { tile: QR_TILES, line: 0 }
      const w = (cell.line << 10) | cell.tile
      map[(r * 32 + c) * 2] = w & 0xff
      map[(r * 32 + c) * 2 + 1] = w >> 8
    }
  }
  const render = renderTable()
  const renderBytes = new Uint8Array(render.length * 2)
  render.forEach((w, i) => {
    renderBytes[2 * i] = w & 0xff
    renderBytes[2 * i + 1] = w >> 8
  })
  const parts = [code, gfExp(), gfLog(), gen, map, renderBytes, specRecords(spec, true)]
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0))
  let o = 0
  for (const part of parts) {
    out.set(part, o)
    o += part.length
  }
  if (Math.floor(at / 0x8000) !== Math.floor((at + out.length - 1) / 0x8000)) throw new Error('the box-score code must be in one bank')
  return out
}

// Puts the code in (room from `claim`, an offset in one bank) and the hook to it; returns the ROM.
export function snesQrApply(rom: Uint8Array, site: SnesQrSite, spec: BoxSpec, gsp: number, claim: (rom: Uint8Array, size: number) => { rom: Uint8Array; at: number }): Uint8Array {
  const size = snesQrBlob(0, site, spec, gsp).length
  const claimed = claim(rom, size)
  const out = claimed.rom
  out.set(snesQrBlob(claimed.at, site, spec, gsp), claimed.at)
  const hook = snesAddress(claimed.at) + SNES_HOOK
  out.set([0x22, hook & 0xff, (hook >> 8) & 0xff, hook >> 16], site.site)
  return out
}

// The game's own jsl back, and the code's room unused.
export function snesQrRemove(rom: Uint8Array, site: SnesQrSite): void {
  const at = snesQrTarget(rom, site)
  if (at === null || at === undefined) return
  rom.fill(0xff, at, at + snesBlobLength(rom, at))
  rom.set(site.original, site.site)
}
