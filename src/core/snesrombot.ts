// The SNES ROM bot: a stronger computer opponent for the SA-1 builds of NHL 94, by the NHL94 Match Viewer project
// (github.com/nhl94dotcom/NHL94MatchViewer), built on the NHL '94 SNES disassembly by Abdul Ahmad
// (https://github.com/abdulahmad/NHL94SNES) and on McMarkis's (Mhopkinsinc) SA-1 build, with permission: McMarkis agreed
// on 2026-12-25 to NOSE4Web offering it for other SA-1 ROMs. Disassembly support: chaos, StaticEck, McMarkis and Drezz.
// Special thanks to smozoma and kingraph. The credit is a condition of using it: README.md, the SNES Hacks page, the hack
// sheet and the Help page give it (SNES_ROM_BOT_CREDIT).
//
// This is their ROM Bot 4 (package of 2026-12-27): four pieces, each inside one bank, at any bank and address, and eight
// places in the game that call the first piece. Only the first piece differs from 3.2's (snesrombotdata32.ts), and is made
// from it (snesrombot4data.ts). The site had 3.1 (snesrombotdata.ts), 3.2 and 3.3 before it; all are kept, to know the
// ROMs with them. In a one-player game it takes the computer's team by pressing pad 2's buttons. Memory: $40:C000-$C1EF.
// The first piece:
//   +0 the marker ROMBOT94; +8 the version; +9 the switch, 1 on; +10 the level: 0 Expert, 2 Easy, 3 Medium, 4 Hard.
import { ROM_BOT_TEXTS } from './rombot'
import { findCodeAll } from './snes'
import { MAIN_4_ADDRESSES, MAIN_4_EDITS } from './snesrombot4data'
import { SNES_ROM_BOT_PIECES as PIECES_31 } from './snesrombotdata'
import { SNES_ROM_BOT_PIECES as PIECES_32, type SnesRomBotPiece } from './snesrombotdata32'

export const SNES_ROM_BOT_CREDIT =
  "The SNES ROM bot is by NHL94 Match Viewer, built on the NHL '94 SNES disassembly by Abdul Ahmad (https://github.com/abdulahmad/NHL94SNES) and on the SA-1 build of the game by McMarkis (Mhopkinsinc), with permission. Disassembly support: chaos, StaticEck, McMarkis and Drezz. Special thanks to smozoma and kingraph."

// The option's amount: 0 off, then the levels from the easiest; and each one's byte in the code.
export const SNES_ROM_BOT_TEXTS = (['off', 'easy', 'medium', 'hard', 'expert'] as const).map((level) => ROM_BOT_TEXTS[level])
export const SNES_ROM_BOT_EXPERT = 4
const LEVEL_BYTES = [-1, 2, 3, 4, 0]
export const SNES_ROM_BOT_SWITCH_AT = 9
export const SNES_ROM_BOT_LEVEL_AT = 10

const BANK = 0x8000
const hex = (value: number, bytes: number) =>
  Array.from({ length: bytes }, (_, i) => ((value >> (8 * i)) & 0xff).toString(16).padStart(2, '0')).join('')
const fromHex = (text: string) => Uint8Array.from(text.match(/../g)!.map((pair) => parseInt(pair, 16)))
// A piece's place in the ROM (an offset) as the game's address, bank and all.
const long = (at: number) => ((0x80 | (at >> 15)) << 16) | (0x8000 + (at % BANK))

// The places in the game, each found by its bytes and those around it ("(....)" the game's own jump, which stays), and
// what goes there: `main` gives the address of an offset in the first piece.
interface Hook {
  before: string
  original: string
  after: string
  hacked: (main: (offset: number) => number) => string
}
const HOOKS: Hook[] = [
  // StartGame: clears the bot's memory.
  { before: 'a901008f4e3440', original: '9cd0799cd279', after: 'a20800', hacked: (main) => `22${hex(main(12), 3)}eaea` },
  // FigureJoy: the bot's team is not the computer's to steer.
  { before: '', original: 'afcc3440', after: 'd0034c....afbc3440d0034c', hacked: (main) => `22${hex(main(164), 3)}` },
  // DoGameFrame: the SA-1's job starts at the bot, which goes on to updateplayers. The address is in two halves.
  { before: '08c22048', original: 'a9a0868f023700a9869f', after: '8f03', hacked: (main) => `a9${hex(main(287), 2)}8f023700a9${hex(main(287) >> 8, 2)}` },
  // puckfaceoff, three places.
  { before: '', original: 'af4e3440', after: 'd010add0', hacked: (main) => `22${hex(main(189), 3)}` },
  { before: '', original: 'af4e3440', after: 'd010add2', hacked: (main) => `22${hex(main(194), 3)}` },
  { before: '', original: 'cd867cd0034c(....)cd887cd0034c(....)', after: '', hacked: (main) => `22${hex(main(221), 3)}d00a4c(....)eaeaeaeaeaeaea` },
  // ChkGoalies and ReturnGoalies: the bot's team has a pad.
  { before: '', original: 'b9d079d017add36d', after: '', hacked: (main) => `22${hex(main(267), 3)}eab0156d` },
  { before: '', original: '99aa77b9d079', after: '', hacked: (main) => `22${hex(main(277), 3)}eaea` },
]

// Where some code is, if it is there once, and the jumps in it; null if not.
function onlyPlace(rom: Uint8Array, before: string, code: string, after: string): { at: number; jumps: number[] } | null {
  const found = findCodeAll(rom, before + code + after)
  return found.length === 1 ? { at: found[0].at + before.length / 2, jumps: found[0].groups } : null
}
const withJump = (code: string, jump: number | undefined) => fromHex(code.replace(/\(\.{4}\)/g, () => hex(jump ?? 0, 2)))

// A piece: its bytes as its package has them (on, at Expert, and as if at its home address), and the addresses in them, as
// in snesrombotdata32.ts.
interface Piece {
  bytes: Uint8Array
  addresses: SnesRomBotPiece['addresses']
}
const HOMES = [0xb98000, 0xba8000, 0xbb8000, 0xbc8000].map((address) => ((address >> 16) & 0x7f) * BANK)

const decoded = (piece: SnesRomBotPiece): Piece => ({ bytes: Uint8Array.from(atob(piece.data.replace(/\s/g, '')), (char) => char.charCodeAt(0)), addresses: piece.addresses })

// A piece's bytes with the addresses in them those of the places (offsets in the ROM) the pieces go to.
function pieceAt({ bytes, addresses }: Piece, places: number[]): Uint8Array {
  const piece = bytes.slice()
  for (const [at, count, target, offset] of addresses) {
    const address = long(places[target] + offset)
    for (let i = 0; i < count; i++) piece[at + i] = (address >> (8 * i)) & 0xff
  }
  return piece
}

// 3.3's main from 3.2's: the version, and in two places how clear the way to a teammate has to be for the bot's goalie to
// pass (22 before).
function main33(main: Piece): Piece {
  const bytes = main.bytes.slice()
  for (const [at, byte] of [[8, 3], [0x1812, 34], [0x184a, 34]]) bytes[at] = byte
  return { ...main, bytes }
}

// 4's main from 3.2's: the edits, and the addresses that 3.2's holds moved along with what they are in and point at.
function main4(main: Piece): Piece {
  const bytes: number[] = []
  const moved = new Map<number, number>()
  let from = 0
  const keep = (to: number) => {
    for (; from < to; from++) {
      moved.set(from, bytes.length)
      bytes.push(main.bytes[from])
    }
  }
  for (const [, kept, dropped, put] of MAIN_4_EDITS.matchAll(/(\d+)-(\d+):([0-9a-f\s]*?)(?=\s+\d+-\d+:|\s*$)/g)) {
    keep(from + Number(kept))
    from += Number(dropped)
    for (const pair of put.replace(/\s/g, '').match(/../g) ?? []) bytes.push(parseInt(pair, 16))
  }
  keep(main.bytes.length)
  const own = new Set(MAIN_4_ADDRESSES.map(([at]) => at))
  const carried = main.addresses.map(([at, count, target, offset]): Piece['addresses'][number] => [moved.get(at)!, count, target, target === 0 ? moved.get(offset)! : offset])
  const made = { bytes: Uint8Array.from(bytes), addresses: [...carried.filter(([at]) => !own.has(at)), ...MAIN_4_ADDRESSES] }
  return { ...made, bytes: pieceAt(made, HOMES) }
}

// Each version the site has put in, the current one first: 4, 3.3, 3.2 and 3.1. The hooks and their offsets in main are the
// same in all.
const VERSIONS: (() => Piece[])[] = [
  () => versionPieces(2).map((piece, n) => (n === 0 ? main4(piece) : piece)),
  () => versionPieces(2).map((piece, n) => (n === 0 ? main33(piece) : piece)),
  () => PIECES_32.map(decoded),
  () => PIECES_31.map(decoded),
]
const versions: Piece[][] = []
const versionPieces = (version: number): Piece[] => (versions[version] ??= VERSIONS[version]())

export const snesRomBotPieces = (version = 0): Uint8Array[] => versionPieces(version).map((piece) => piece.bytes)

export const snesRomBotSize = (n: number, version = 0): number => versionPieces(version)[n].bytes.length

// A version's pieces made for the places they go to.
const piecesAt = (places: number[], version = 0): Uint8Array[] => versionPieces(version).map((piece) => pieceAt(piece, places))

const isAt = (rom: Uint8Array, at: number, bytes: Uint8Array, except = -1) => at >= 0 && at + bytes.length <= rom.length && bytes.every((byte, i) => i === except || rom[at + i] === byte)

export interface SnesRomBotIn {
  // Which version (0 the current one), its level (SNES_ROM_BOT_TEXTS), where its pieces are, and the game's places with
  // their original code.
  version: number
  level: number
  pieces: number[]
  hooks: { at: number; original: Uint8Array }[]
}

// The bot in a ROM, as this file puts it in; 'off' where its places are the game's own; 'other' for anything else, such
// as Match Viewer's own ROM Bot ROMs.
export function snesRomBotIn(rom: Uint8Array): SnesRomBotIn | 'off' | 'other' {
  const start = HOOKS[0]
  const call = findCodeAll(rom, `${start.before}22(....)..eaea${start.after}`)
  if (call.length === 0) return HOOKS.every((hook) => originalAt(rom, hook)) ? 'off' : 'other'
  if (call.length > 1) return 'other'
  const callAt = call[0].at + start.before.length / 2 + 1
  for (let version = 0; version < VERSIONS.length; version++) {
    const places = placesOf(rom, callAt, version)
    if (places) return withHooks(rom, places, version)
  }
  return 'other'
}

// Where a version's pieces are, if they are in the ROM: the first piece from the call in StartGame, and the others from
// the addresses the pieces before them hold.
function placesOf(rom: Uint8Array, callAt: number, version: number): number[] | null {
  const offsetOf = (address: number) => ((address >> 16) & 0x7f) * BANK + ((address & 0xffff) - 0x8000)
  const readLong = (at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)
  const pieces = versionPieces(version)
  const places: number[] = pieces.map(() => -1)
  places[0] = offsetOf(readLong(callAt)) - 12
  for (let round = 1; round < places.length; round++) {
    pieces.forEach((piece, n) => {
      if (places[n] < 0) return
      for (const [at, bytes, target, offset] of piece.addresses) if (bytes === 3 && places[target] < 0) places[target] = offsetOf(readLong(places[n] + at)) - offset
    })
  }
  if (places.some((at, n) => at < 0 || at + snesRomBotSize(n, version) > rom.length)) return null
  return piecesAt(places, version).every((piece, n) => isAt(rom, places[n], piece, n === 0 ? SNES_ROM_BOT_LEVEL_AT : -1)) ? places : null
}

function withHooks(rom: Uint8Array, places: number[], version: number): SnesRomBotIn | 'other' {
  const main = (offset: number) => long(places[0] + offset)
  const hooks: SnesRomBotIn['hooks'] = []
  for (const hook of HOOKS) {
    const place = onlyPlace(rom, hook.before, hook.hacked(main), hook.after)
    if (!place) return 'other'
    hooks.push({ at: place.at, original: withJump(hook.original, place.jumps[0]) })
  }
  const level = LEVEL_BYTES.indexOf(rom[places[0] + SNES_ROM_BOT_LEVEL_AT])
  return { version, level: level > 0 ? level : SNES_ROM_BOT_EXPERT, pieces: places, hooks }
}

// The game's own code at a place, where it is there once (and its two jumps go to the same place).
function originalAt(rom: Uint8Array, hook: Hook): { at: number; jumps: number[] } | null {
  const place = onlyPlace(rom, hook.before, hook.original, hook.after)
  return place && place.jumps.every((jump) => jump === place.jumps[0]) ? place : null
}

// Whether a ROM the bot is not recognised in has one of Match Viewer's: their own ROM Bot ROMs, or another version.
export const snesRomBotMarker = (rom: Uint8Array): boolean => findCodeAll(rom, '524f4d424f543934').length > 0

// The ROM without the bot, and its room unused again; the same ROM where it is not in.
export function withoutSnesRomBot(rom: Uint8Array, bot = snesRomBotIn(rom)): Uint8Array {
  if (typeof bot === 'string') return rom
  const out = rom.slice()
  for (const hook of bot.hooks) out.set(hook.original, hook.at)
  bot.pieces.forEach((at, n) => out.fill(0xff, at, at + snesRomBotSize(n, bot.version)))
  return out
}

// The ROM with the bot in at a level, or why it cannot go in. `roomFor` finds unused room in one bank for so many bytes
// (an offset, or -1); `places` instead puts a version's pieces at these offsets (the tests compare with Match Viewer's
// ROMs, and make ROMs with an earlier version).
export function withSnesRomBot(rom: Uint8Array, level: number, roomFor: (rom: Uint8Array, size: number) => number, places?: number[], version = 0): Uint8Array | 'places' | 'room' {
  const sites = HOOKS.map((hook) => originalAt(rom, hook))
  if (sites.some((site) => !site)) return 'places'
  const out = rom.slice()
  const at: number[] = places ? places.slice() : HOMES.map(() => -1)
  if (!places) {
    version = 0
    const pieces = snesRomBotPieces()
    // The largest piece first, and each one's room taken before the next one looks for its own.
    const order = pieces.map((_, n) => n).sort((a, b) => pieces[b].length - pieces[a].length)
    for (const n of order) {
      at[n] = roomFor(out, pieces[n].length)
      if (at[n] < 0) return 'room'
      out.set(pieces[n], at[n])
    }
  }
  piecesAt(at, version).forEach((piece, n) => out.set(piece, at[n]))
  out[at[0] + SNES_ROM_BOT_LEVEL_AT] = LEVEL_BYTES[level]
  const main = (offset: number) => long(at[0] + offset)
  HOOKS.forEach((hook, n) => out.set(withJump(hook.hacked(main), sites[n]!.jumps[0]), sites[n]!.at))
  return out
}
