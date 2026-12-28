// The SNES ROM bot: a stronger computer opponent for the SA-1 builds of NHL 94, by the NHL94 Match Viewer project
// (github.com/nhl94dotcom/NHL94MatchViewer), built on the NHL '94 SNES disassembly by Abdul Ahmad
// (https://github.com/abdulahmad/NHL94SNES) and on McMarkis's (Mhopkinsinc) SA-1 build, with permission: McMarkis agreed
// on 2026-12-25 to NOSE4Web offering it for other SA-1 ROMs. Disassembly support: chaos, StaticEck, McMarkis and Drezz.
// Special thanks to smozoma and kingraph. The credit is a condition of using it: README.md, the SNES Hacks page, the hack
// sheet and the Help page give it (SNES_ROM_BOT_CREDIT).
//
// This is their ROM Bot 3.3 (package of 2026-12-27): four pieces, each inside one bank, at any bank and address, and eight
// places in the game that call the first piece. It is 3.2 (snesrombotdata32.ts) but for three bytes (MAIN_33). The site
// had 3.1 (snesrombotdata.ts) and 3.2 before it; both are kept, to know the ROMs with them. In a one-player game it takes
// the computer's team by pressing pad 2's buttons. Memory: $40:C000-$C1EF. The first piece:
//   +0 the marker ROMBOT94; +8 the version; +9 the switch, 1 on; +10 the level: 0 Expert, 2 Easy, 3 Medium, 4 Hard.
import { ROM_BOT_TEXTS } from './rombot'
import { findCodeAll } from './snes'
import { SNES_ROM_BOT_PIECES as PIECES_31 } from './snesrombotdata'
import { SNES_ROM_BOT_PIECES } from './snesrombotdata32'

export const SNES_ROM_BOT_CREDIT =
  "The SNES ROM bot is by NHL94 Match Viewer, built on the NHL '94 SNES disassembly by Abdul Ahmad (https://github.com/abdulahmad/NHL94SNES) and on the SA-1 build of the game by McMarkis (Mhopkinsinc), with permission. Disassembly support: chaos, StaticEck, McMarkis and Drezz. Special thanks to smozoma and kingraph."

// The option's amount: 0 off, then the levels from the easiest; and each one's byte in the code.
export const SNES_ROM_BOT_TEXTS = Object.values(ROM_BOT_TEXTS)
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

// Each version the site has put in, the current one first (3.3, 3.2, 3.1). The hooks and their offsets in main are the
// same in all.
const VERSIONS = [SNES_ROM_BOT_PIECES, SNES_ROM_BOT_PIECES, PIECES_31]
// What 3.3 changes in 3.2's main (offset, byte): the version, and in two places how clear the way to a teammate has to be
// for the bot's goalie to pass (22 before).
const MAIN_33 = [[8, 3], [0x1812, 34], [0x184a, 34]]
const pieces: Uint8Array[][] = []
// A version's pieces as its package has them: on, at Expert, and as if at their home addresses.
export function snesRomBotPieces(version = 0): Uint8Array[] {
  if (pieces[version]) return pieces[version]
  const made = VERSIONS[version].map((piece) => Uint8Array.from(atob(piece.data.replace(/\s/g, '')), (char) => char.charCodeAt(0)))
  if (version === 0) for (const [at, byte] of MAIN_33) made[0][at] = byte
  return (pieces[version] = made)
}

export const snesRomBotSize = (n: number, version = 0): number => VERSIONS[version][n].size

// A version's pieces made for the places (offsets in the ROM) they go to.
function piecesAt(places: number[], version = 0): Uint8Array[] {
  return snesRomBotPieces(version).map((home, n) => {
    const piece = home.slice()
    for (const [at, bytes, target, offset] of VERSIONS[version][n].addresses) {
      const address = long(places[target] + offset)
      for (let i = 0; i < bytes; i++) piece[at + i] = (address >> (8 * i)) & 0xff
    }
    return piece
  })
}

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
  const places: number[] = VERSIONS[version].map(() => -1)
  places[0] = offsetOf(readLong(callAt)) - 12
  for (let round = 1; round < places.length; round++) {
    VERSIONS[version].forEach((piece, n) => {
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
  const at: number[] = places ? places.slice() : SNES_ROM_BOT_PIECES.map(() => -1)
  if (!places) {
    version = 0
    // The largest piece first, and each one's room taken before the next one looks for its own.
    const order = SNES_ROM_BOT_PIECES.map((_, n) => n).sort((a, b) => SNES_ROM_BOT_PIECES[b].size - SNES_ROM_BOT_PIECES[a].size)
    for (const n of order) {
      at[n] = roomFor(out, SNES_ROM_BOT_PIECES[n].size)
      if (at[n] < 0) return 'room'
      out.set(snesRomBotPieces()[n], at[n])
    }
  }
  piecesAt(at, version).forEach((piece, n) => out.set(piece, at[n]))
  out[at[0] + SNES_ROM_BOT_LEVEL_AT] = LEVEL_BYTES[level]
  const main = (offset: number) => long(at[0] + offset)
  HOOKS.forEach((hook, n) => out.set(withJump(hook.hacked(main), sites[n]!.jumps[0]), sites[n]!.at))
  return out
}
