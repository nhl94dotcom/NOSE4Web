import { readAscii, readU16LE, writeU16LE } from './bytes'

// NHL '94 on the SNES. What the editor knows of it comes from the community's
// disassembly of the game, NHL94SNESVault (github.com/Mhopkinsinc/NHL94SNESVault).
//
// The ROM is "LoROM": the game sees it in 32 KB banks, bank $80 at its start,
// each at addresses $8000 to $FFFF. Some copies start with a 512-byte header
// added by old copier devices, which the editor keeps but leaves out of
// every place it names in the ROM. The 32-team build of NHL94SNES-SA1 is an
// SA-1 cartridge, which maps its first 2 MB the same way.

const COPIER_HEADER = 512
// The game's own header, at the end of the first bank.
const HEADER_AT = 0x7fc0
const TITLE = "NHL '94"
const MAP_MODE_AT = HEADER_AT + 0x15
// LoROM at the fast speed, as the original game is, and SA-1.
const MAP_MODES = [0x30, 0x23]
const INVERSE_CHECKSUM_AT = HEADER_AT + 0x1c
const CHECKSUM_AT = HEADER_AT + 0x1e
const BANK_SIZE = 0x8000

function hasTitle(file: Uint8Array, start: number): boolean {
  return (
    file.length >= start + HEADER_AT + 0x20 &&
    readAscii(file, start + HEADER_AT, TITLE.length) === TITLE &&
    MAP_MODES.includes(file[start + MAP_MODE_AT])
  )
}

// The ROM without its copier header, and the header, if the file is the SNES
// game. Null for any other file.
export function splitSnesFile(file: Uint8Array): { rom: Uint8Array; copierHeader: Uint8Array | null } | null {
  if (hasTitle(file, 0)) return { rom: file.slice(), copierHeader: null }
  if (hasTitle(file, COPIER_HEADER)) return { rom: file.slice(COPIER_HEADER), copierHeader: file.slice(0, COPIER_HEADER) }
  return null
}

// Where in the ROM the game's address `bank:address` is.
export function loRomOffset(bank: number, address: number): number {
  return (bank & 0x7f) * BANK_SIZE + (address - 0x8000)
}

// The game's address for a place in the ROM, in the given bank's numbering.
export function loRomAddress(offset: number): number {
  return 0x8000 + (offset % BANK_SIZE)
}

export function loRomBank(offset: number, like: number): number {
  return (like & 0x80) | Math.floor(offset / BANK_SIZE)
}

// The game does not check its checksum, but emulators report a wrong one, so
// it is put right. It is the sum of every byte, with the checksum taken as
// 0 and its inverse as $FFFF. That is clear only for a ROM of a power-of-two
// size; any other is left as it is.
export function fixSnesChecksum(rom: Uint8Array): void {
  if (rom.length < BANK_SIZE || (rom.length & (rom.length - 1)) !== 0) return
  writeU16LE(rom, INVERSE_CHECKSUM_AT, 0xffff)
  writeU16LE(rom, CHECKSUM_AT, 0)
  let sum = 0
  for (const byte of rom) sum += byte
  writeU16LE(rom, CHECKSUM_AT, sum & 0xffff)
  writeU16LE(rom, INVERSE_CHECKSUM_AT, ~sum & 0xffff)
}

// The ROM grown to 2 MB, as the fighting patch (snesfight.ts) and the game
// music (snesgamemusic.ts) grow it for room: the new part unused ($FF), seen
// by the game as banks $A0 to $BF of its second megabyte, and the header's
// ROM size ($0B, 2^11 KB) saying 2 MB. A ROM of 2 MB or more is given back as
// it is. The checksum is put right when the ROM is built (fixSnesChecksum).
export const SNES_GROWN_SIZE = 0x200000
const ROM_SIZE_AT = HEADER_AT + 0x17
export function grownSnesRom(rom0: Uint8Array): Uint8Array {
  if (rom0.length >= SNES_GROWN_SIZE) return rom0
  const rom = new Uint8Array(SNES_GROWN_SIZE).fill(0xff)
  rom.set(rom0)
  rom[ROM_SIZE_AT] = 0x0b
  return rom
}

export function snesChecksum(rom: Uint8Array): number {
  return readU16LE(rom, CHECKSUM_AT)
}

// ------------------------------------------------------------ finding data
// Some ROMs are rebuilt from the disassembly with their code and data in new
// places (one with all 32 of today's teams, for example), so the editor finds
// the tables it edits by the game's code that loads them, wherever that is.
// `pattern` is the code as hex, with a group for each part wanted, (..) for a
// byte and (....) for a word, low byte first, and .. for a byte that may be
// anything. Where the code is in several places, as when several routines
// load the same table, they must all give the same values; the first place
// is returned. The whole ROM is searched, as rebuilt ROMs have code in their
// added banks.

export function findCode(rom: Uint8Array, pattern: string): { at: number; groups: number[] } | null {
  const all = findCodeAll(rom, pattern)
  if (all.length === 0 || all.some((match) => match.groups.some((value, i) => value !== all[0].groups[i]))) return null
  return all[0]
}

// Reading a ROM's hacks searches it about 330 times. searchingOften makes an index of it first, of where each two bytes
// in a row are, for the searches `run` makes of this ROM: about five times quicker. `run` must not change the ROM's
// bytes, nor wait for anything (the index is put away when it returns).
let searchIndex: { rom: Uint8Array; starts: Uint32Array; places: Uint32Array } | null = null

export function searchingOften<T>(rom: Uint8Array, run: () => T): T {
  const before = searchIndex
  if (before?.rom === rom) return run()
  // The places of the pair n are places[starts[n]] up to places[starts[n + 1]], in ROM order.
  const starts = new Uint32Array(0x10001)
  for (let i = 0; i + 1 < rom.length; i++) starts[((rom[i] << 8) | rom[i + 1]) + 1]++
  for (let n = 0; n < 0x10000; n++) starts[n + 1] += starts[n]
  const next = starts.slice()
  const places = new Uint32Array(rom.length)
  for (let i = 0; i + 1 < rom.length; i++) places[next[(rom[i] << 8) | rom[i + 1]]++] = i
  searchIndex = { rom, starts, places }
  try {
    return run()
  } finally {
    searchIndex = before
  }
}

// How many of each byte a ROM has, counted in every 61st place and kept for its next search. It only says which byte of
// a pattern to look for first, so a sample taken before the ROM was changed in place affects the speed, never what is
// found.
const samples = new WeakMap<Uint8Array, Uint32Array>()
function sampleOf(rom: Uint8Array): Uint32Array {
  let counts = samples.get(rom)
  if (!counts) {
    counts = new Uint32Array(256)
    for (let i = 0; i < rom.length; i += 61) counts[rom[i]]++
    samples.set(rom, counts)
  }
  return counts
}

// Every place the code is, in ROM order. None for a pattern with no fixed byte.
export function findCodeAll(rom: Uint8Array, pattern: string): { at: number; groups: number[] }[] {
  // Each byte of the pattern, null where it varies, and where each group starts and how long it is.
  const bytes: (number | null)[] = []
  const groups: { at: number; size: number }[] = []
  for (const [, fixed, group] of pattern.matchAll(/([0-9a-f]{2})|\(((?:\.\.)+)\)|\.\./g)) {
    if (fixed) bytes.push(parseInt(fixed, 16))
    else if (group) {
      groups.push({ at: bytes.length, size: group.length / 2 })
      for (let i = 0; i < group.length / 2; i++) bytes.push(null)
    } else bytes.push(null)
  }
  const values = (at: number) => groups.map((group) => (group.size === 2 ? readU16LE(rom, at + group.at) : rom[at + group.at]))
  const matches: { at: number; groups: number[] }[] = []
  // With an index (searchingOften), only where the two fixed bytes in a row that the ROM has fewest of are.
  if (searchIndex?.rom === rom) {
    const { starts, places } = searchIndex
    let pairAt = -1
    let pair = 0
    let fewest = Infinity
    for (let i = 0; i + 1 < bytes.length; i++) {
      const [a, b] = [bytes[i], bytes[i + 1]]
      if (a === null || b === null) continue
      const count = starts[((a << 8) | b) + 1] - starts[(a << 8) | b]
      if (count < fewest) [fewest, pair, pairAt] = [count, (a << 8) | b, i]
    }
    if (pairAt >= 0) {
      for (let p = starts[pair]; p < starts[pair + 1]; p++) {
        const at = places[p] - pairAt
        if (at < 0 || at + bytes.length > rom.length) continue
        if (bytes.every((byte, i) => byte === null || rom[at + i] === byte)) matches.push({ at, groups: values(at) })
      }
      return matches
    }
  }
  // Only where the fixed byte the ROM has fewest of is, by its sample: the browser finds each quickly.
  const counts = sampleOf(rom)
  let key = -1
  bytes.forEach((byte, i) => {
    if (byte !== null && (key < 0 || counts[byte] < counts[bytes[key]!])) key = i
  })
  if (key < 0) return matches
  const last = rom.length - bytes.length
  for (let found = rom.indexOf(bytes[key]!, key); found >= 0 && found - key <= last; found = rom.indexOf(bytes[key]!, found + 1)) {
    const at = found - key
    if (bytes.every((byte, i) => byte === null || rom[at + i] === byte)) matches.push({ at, groups: values(at) })
  }
  return matches
}

// ------------------------------------------------------------- team table
// The game finds a team's block from a table of its address, bank and a zero,
// one entry a team in team number order. Its code loads the table as LDA
// #bank, STA $8F, LDA #address, STA $8D, then reads the entry for team A * 4.
// The table ends where an entry stops looking like one; in the original game
// the first team block follows it. The original's is at $9C:A5E7, 28 teams.
const TEAM_TABLE_LOADER = '0a0aa8a9(..)00858fa9(....)858db78d858da0040018778d'
const MAX_TEAMS = 64

export function findSnesTeamTable(rom: Uint8Array): { offset: number; count: number } | null {
  const loader = findCode(rom, TEAM_TABLE_LOADER)
  if (!loader) return null
  const [bank, address] = loader.groups
  const offset = loRomOffset(bank, address)
  if (address < 0x8000 || offset >= rom.length) return null
  const entryBank = rom[offset + 2]
  let count = 0
  while (count < MAX_TEAMS) {
    const at = offset + count * 4
    if (at + 4 > rom.length || readU16LE(rom, at) < 0x8000 || rom[at + 2] !== entryBank || rom[at + 3] !== 0) break
    count++
  }
  return count > 0 ? { offset, count } : null
}

// ------------------------------------------------------------ team colours
// Each team has two strips of 16 colours: the home team's, which is white,
// and the visitors', which is dark. They are kept in two tables of 32 bytes a
// team, in team order, apart from the team data. The game's code that loads
// them takes the home or visiting team's number ($1C98 or $1C9A in the
// original game; the SA-1 build keeps them elsewhere, two bytes apart as
// ever), times 32, and adds the table's address (ADC #address, then LDA
// #bank), so the tables are found wherever a ROM has them; one whose loader
// has been changed some other way has its colours left alone.
const STRIP_LOADER = 'ad(....)0a0a0a0a0a1869(....)850ca9(..)00'
export const STRIP_BYTES = 32
// Where the original game's code has the home loader, $9F:B91C. A ROM that
// has it there keeps its code where the original game does.
const ORIGINAL_HOME_LOADER = 0xfb91c

function stripLoader(rom: Uint8Array, side: 'home' | 'away'): { at: number; table: number } | null {
  // The two loaders, by the team number each reads: the home team's first.
  const loaders = findCodeAll(rom, STRIP_LOADER)
  const teams = [...new Set(loaders.map((loader) => loader.groups[0]))].sort((a, b) => a - b)
  if (teams.length !== 2 || teams[1] !== teams[0] + 2) return null
  const mine = loaders.filter((loader) => loader.groups[0] === teams[side === 'home' ? 0 : 1])
  if (mine.some((loader) => loader.groups[1] !== mine[0].groups[1] || loader.groups[2] !== mine[0].groups[2])) return null
  const [, address, bank] = mine[0].groups
  const table = loRomOffset(bank, address)
  return address >= 0x8000 && table + STRIP_BYTES <= rom.length ? { at: mine[0].at, table } : null
}

// The address the game keeps the home team's number at: $1C98 in the
// original game. The SA-1 build has moved all the variables near it by the
// same amount, so this says where the others are too.
export function snesHomeTeamAddress(rom: Uint8Array): number | null {
  const teams = [...new Set(findCodeAll(rom, STRIP_LOADER).map((loader) => loader.groups[0]))].sort((a, b) => a - b)
  return teams.length === 2 && teams[1] === teams[0] + 2 ? teams[0] : null
}

export function snesStripTables(rom: Uint8Array): { home: number; away: number } | null {
  const [home, away] = [stripLoader(rom, 'home'), stripLoader(rom, 'away')]
  return home && away ? { home: home.table, away: away.table } : null
}

// Whether the game's code is where the original game has it, as it is in the
// original and in ROMs patched in place. The hacks are only put in where it is.
export function snesCodeInPlace(rom: Uint8Array): boolean {
  return stripLoader(rom, 'home')?.at === ORIGINAL_HOME_LOADER
}

// ---------------------------------------------------------- player sprites
// The players are drawn from frames of sprites. A table at $82:8000 holds
// each frame's place, as a distance from the table; a frame is a 22-byte
// header, 7 bytes for each sprite (x, y, first tile, flags, size), and its
// tiles, 32 bytes each in the SNES's planar 4-bit form. The game puts the
// tiles in video memory in rows of 16, which a sprite's tile numbers count
// in, in two parts: the first from tile 0, as many as the header's +$0C
// says, and the rest from the row after the first part ends. A player's
// first part is a row at most; a team logo's can be more. From the
// disassembly's notes on sprite frames.
const FRAME_TABLE = 0x10000
const FRAME_HEADER = 0x16
const SPRITE_ENTRY = 7
const INLINE_TILES = 0x80

export interface SpriteImage {
  width: number
  height: number
  // Colour numbers, 0 for see-through.
  pixels: Uint8Array
}

export function tilePixel(rom: Uint8Array, tile: number, x: number, y: number): number {
  const bit = 7 - x
  const low = tile + y * 2
  const high = tile + 16 + y * 2
  return ((rom[low] >> bit) & 1) | (((rom[low + 1] >> bit) & 1) << 1) | (((rom[high] >> bit) & 1) << 2) | (((rom[high + 1] >> bit) & 1) << 3)
}

// How many frames there are to draw. The first frame follows the table, so its
// place says: 976 in the original game. Fighting (snesfight.ts) moves frame 1
// to another bank and puts its own frames' entries where it was, after the
// original's, which stay.
const ORIGINAL_FRAMES = 976
function snesSpriteFrameCount(rom: Uint8Array): number {
  return readU16LE(rom, FRAME_TABLE + 2) === 0 ? Math.floor(readU16LE(rom, FRAME_TABLE) / 4) : ORIGINAL_FRAMES
}

// Frame `id` (counted from 1), or null where it cannot be drawn on its own.
export function snesSpriteFrame(rom: Uint8Array, id: number): SpriteImage | null {
  const at = snesSpriteFrameAt(rom, id)
  return at === null ? null : drawSpriteFrame(rom, at)
}

function snesSpriteFrameAt(rom: Uint8Array, id: number): number | null {
  if (id < 1 || id > snesSpriteFrameCount(rom)) return null
  const entry = FRAME_TABLE + (id - 1) * 4
  return (readU16LE(rom, entry + 2) + 2) * BANK_SIZE + readU16LE(rom, entry)
}

// Frame `id`'s pixels where the game draws them, from the point it is drawn
// at: [x, y, colour] for each one that shows. Null where it cannot be drawn.
// The big font's letters keep their tiles after them too, though without the
// header's flag for it: `tilesAfter` says to read them there all the same.
export function snesSpriteFrameDots(rom: Uint8Array, id: number, tilesAfter = false): [number, number, number][] | null {
  const at = snesSpriteFrameAt(rom, id)
  return at === null ? null : frameDots(rom, at, tilesAfter)
}

// The frame at `frame` in `rom`, which may also be a sprite set unpacked from
// the ROM, such as the team logos.
export function drawSpriteFrame(rom: Uint8Array, frame: number): SpriteImage | null {
  const dots = frameDots(rom, frame)
  if (!dots || dots.length === 0) return null
  const xs = dots.map((d) => d[0])
  const ys = dots.map((d) => d[1])
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)]
  const width = Math.max(...xs) - minX + 1
  const height = Math.max(...ys) - minY + 1
  const pixels = new Uint8Array(width * height)
  for (const [x, y, colour] of dots) pixels[(y - minY) * width + (x - minX)] = colour
  return { width, height, pixels }
}

function frameDots(rom: Uint8Array, frame: number, tilesAfter = false): [number, number, number][] | null {
  if (frame + FRAME_HEADER > rom.length || !(tilesAfter || rom[frame + 1] & INLINE_TILES)) return null
  const count = rom[frame]
  const firstPart = readU16LE(rom, frame + 0x0c) / 32
  const secondPartAt = Math.max(1, Math.ceil(firstPart / 16)) * 16
  const tiles = frame + FRAME_HEADER + count * SPRITE_ENTRY
  const signed = (o: number) => (readU16LE(rom, o) ^ 0x8000) - 0x8000

  const dots: [number, number, number][] = []
  for (let s = 0; s < count; s++) {
    const p = frame + FRAME_HEADER + s * SPRITE_ENTRY
    const [left, top, first, flags] = [signed(p), signed(p + 2), rom[p + 4], rom[p + 5]]
    const size = rom[p + 6] === 0xff ? 16 : 8
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = flags & 0x40 ? size - 1 - x : x
        const fy = flags & 0x80 ? size - 1 - y : y
        const place = first + (fx >> 3) + (fy >> 3) * 16
        const tile = tiles + (place < secondPartAt ? place : firstPart + place - secondPartAt) * 32
        if (tile + 32 > rom.length) return null
        const colour = tilePixel(rom, tile, fx & 7, fy & 7)
        if (colour) dots.push([left + x, top + y, colour])
      }
    }
  }
  return dots
}

// A skater from the side and from behind, and a goalie facing out: what the
// team page shows a strip on.
const PREVIEW_FRAMES = [13, 1, 615]

export function snesPreviewSprites(rom: Uint8Array): SpriteImage[] {
  return PREVIEW_FRAMES.map((id) => snesSpriteFrame(rom, id)).filter((image): image is SpriteImage => image !== null)
}
