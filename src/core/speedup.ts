import { readU16, readU32, writeU16, writeU32 } from './bytes'
import { crc32 } from './zip'

// The speed-up for NHL 94 on the Genesis: faster copies of the game's busiest routines, by Abdul Ahmad (abdulahmad), from
// the mods/speed of their disassembly (https://github.com/abdulahmad/NHL94Genesis), with permission. The NHL94 Match
// Viewer project made it a patch for other ROMs (github.com/nhl94dotcom/NHL94MatchViewer,
// analysis/scoring_map/rom_speed_patch.py; this is version 1, of 2026-12-25). Disassembly support: chaos, StaticEck,
// McMarkis (Mhopkinsinc) and Drezz. Special thanks to smozoma and kingraph. The credit is a condition of using it:
// README.md, the Hacks page, the hack sheet and the Help page give it (SPEED_UP_CREDIT).
//
// One block of 5,240 bytes that runs at any even address, no RAM: +0 the marker SPEEDH94, +8 the version, +9 a bit for
// each piece that is in. The game plays the same; fewer of its loops run late.
//
// Eight pieces, each on its own: the routine starts with a jmp to its copy. A piece goes in only where the ROM's own
// routine is the original, but for a few places whose bytes are carried into the copy: values (a table's address, a
// delay) and calls that options put there. So the speed-up goes in after everything else, and comes out first
// (hackRom), the other options are looked for with it out (detectHacks), and buildRom puts it in afresh, in case what
// it copied has changed since.
export const SPEED_UP_CREDIT =
  "The speed-up is by Abdul Ahmad, from their NHL '94 disassembly (https://github.com/abdulahmad/NHL94Genesis). Disassembly support: chaos, StaticEck, McMarkis (Mhopkinsinc) and Drezz. Special thanks to smozoma and kingraph."

interface Carried {
  at: number
  size: number
  // Where it is in the block.
  block: number
  // A call: the original's bytes, or a jsr (and nops after it), else the piece stays out.
  call?: boolean
  // The original's bytes where the block's are others.
  original?: string
}
interface Piece {
  // What it does, for the Hacks page.
  title: string
  at: number
  // The bytes its jmp goes over, and its copy's place in the block.
  old: string
  entry: number
  // Address, length and CRC32 (with what is carried as in the original).
  original: [number, number, number][]
  carried: Carried[]
}
export const SPEED_UP_PIECES: Piece[] = [
  {
    title: 'moving the players',
    at: 0xa9d6,
    old: '08380007c2ec',
    entry: 0x4de,
    original: [[0xa9d6, 1294, 0x4e6076c5], [0xaee4, 210, 0x9778970c], [0x13040, 22, 0x607150a3]],
    carried: [
      // The A / B hold timers' start (then for pads 3 and 4), the puck's friction, the animations' table.
      { at: 0xad04, size: 2, block: 0x8f2 },
      { at: 0xad0a, size: 2, block: 0x8f8 },
      { at: 0xac1d, size: 1, block: 0x807 },
      { at: 0xaefc, size: 4, block: 0x6dc },
      // Slowing down; the falling-down flag cleared; pad 2 read (the ROM bot's call); setsflags8bit1 and PlaceBoardFall.
      { at: 0xac1e, size: 40, block: 0x808, call: true },
      { at: 0xaf76, size: 6, block: 0x756, call: true },
      { at: 0xad32, size: 6, block: 0x924, call: true, original: '610066247802' },
      { at: 0xaa3a, size: 6, block: 0x542, call: true },
      { at: 0xaaa0, size: 6, block: 0x5c2, call: true },
    ],
  },
  {
    title: 'collisions',
    at: 0x138ac,
    old: '4278bfa008380007c2ec',
    entry: 0x314,
    original: [[0x138ac, 250, 0x50c5f6fd], [0x106e0, 90, 0x9fbcaaa4], [0x1454c, 212, 0x5b852ab4]],
    // The sticks' hot points' table.
    carried: [{ at: 0x106f6, size: 4, block: 0x392 }],
  },
  {
    title: 'collisions between players',
    at: 0x139a6,
    old: '082b00050063',
    entry: 0x26a,
    original: [[0x139a6, 116, 0xb41dee82], [0x13a1a, 78, 0xeeaf84d1], [0x13ba8, 6, 0x6a9340bf]],
    carried: [],
  },
  {
    title: 'the collision test',
    at: 0x13a1a,
    old: '48e7fff0ed44',
    entry: 0x202,
    original: [[0x13a1a, 78, 0xeeaf84d1], [0x13ba8, 6, 0x6a9340bf]],
    carried: [],
  },
  {
    title: 'drawing the players',
    at: 0x167aa,
    old: '3f2b000448e7fce0',
    entry: 0x1404,
    original: [[0x167aa, 104, 0x95a9faa4], [0x16882, 158, 0xa9f25a5a]],
    // The sprite frames' table.
    carried: [{ at: 0x167d0, size: 4, block: 0x142a }],
  },
  {
    title: 'drawing the crowd',
    at: 0x161d0,
    old: '08380004c2f4',
    entry: 0xaec,
    original: [[0x161d0, 302, 0x776ab824], [0xa4b54, 11610, 0x7ea51cba]],
    carried: [],
  },
  {
    title: 'recording the replay',
    at: 0xa8ca,
    old: '08380004c2ea',
    entry: 0xde,
    original: [[0xa8ca, 266, 0x6b09918f]],
    carried: [],
  },
  {
    title: 'skating',
    at: 0x10bc2,
    old: 'e54241fa029e',
    entry: 0x1256,
    original: [[0x10bc2, 436, 0x39e7fda1], [0x1575a, 32, 0x561b589c]],
    // The energy a shift takes.
    carried: [{ at: 0x10d42, size: 2, block: 0x13cc }],
  },
]

const BLOCK = `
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
AAMABGcAAApEQFBAAkAAB+NA0PAAADArAFo0MAAASmsAXGsAADyfawBcagAAQlhrAFpYQEpwAP5qAAAmQkBCawBaCKsABQBiCKsAAQBjCKsABQBkCAEAAGYA
AAZCawBYMDAAAmoAAAREQDdAAFyfKwBlagAAGEIrAGW0awAGZwAADDdCAAYXfAAEAGWfKwBeagAABkIrAF6fKwBfagAABkIrAF8IOAAGwvBnAAAoQkAQKwBm
awAAHtBABkABNjR8xs5D6gNkCCsABgBiZwLDSlJyAAAMaxRcAFhnAADCDGsa9ABYZwAAuCgXSmsAGGYAADh0BggrAAAAYmcAAAR0CTArAChnAAAO5GBmAAAE
cAGRawAoMCsAKmcAAA7kYGYAAARwAZFrACowKwAoZwAABsHE0ZMwKwAqZwAACMHE0asAFEprABhrAABWZgAACkprACxnAABK40SZawAs40SZawAs5EwwKwAs
wcTRqwAYagAALkKrABhEawAs4OsALHAFkCsALGoAAARCQAxAAANiAAAOBkAALD8ATrkAAREyPCsAUrx4t6pmAAAeCCsAAABjZgAAFAg4AAfC7GYAAAp4/k65
AADGVgg4AADC7mYAACZKeNQSZwAAHlN41BJnAAAGagAAEkJ41BIx/BERvwYx/BERvwi8eMMgZgAAGk65AAETQEJEMfz//8MYTrkAALDoYAAAHrx4wyJmAAAW
TrkAARNYeAIx/P//wxhOuQAAsOgMRgALbgABOEp4wyxnAACUvHjDJGYAAIxOuQABE3BChEJ4wxg/OMMoMfjDLMMoPzjDIDH4wyTDID84vwYx+L8IvwY/OL8O
Mfi/Cr8OPzjUHjH41CDUHj84vngx+L6GvnhOuQAAsOgx+L54voYx3754MfjUHtQgMd/UHjH4vw6/CjHfvw4x+L8Gvwgx378GMfjDIMMkMd/DIDH4wyjDLDHf
wyhKeMMuZwAAlrx4wyZmAACOTrkAAROIeAIx/AABwxg/OMMqMfjDLsMqPzjDIjH4wybDIj84vwYx+L8IvwY/OL8QMfi/DL8QPzjUHjH41CDUHj84vngx+L6G
vnhOuQAAsOgx+L54voYx3754MfjUHtQgMd/UHjH4vxC/DDHfvxAx+L8Gvwgx378GMfjDIsMmMd/DIjH4wyrDLjHfwyowKwA2QkESMwA45UEgfAABjXwgcBAA
NHzGzkPqA2QIKwAGAGJnAsNKTpBCawBOQmsAUDQTNisAFLRrABxmAAAKtmsAIGcAAAhOuQABOKwwB+NAkWsAMmoAAAZCawAyN2sAMgAw1vwAgAxrAA//0m0A
+rJYj051CDgABML0ZgAB/iJ8AApLVNPpAAQ4OL0cOji9GAg4AAfC7GcAAAp4wCo8AAABAEJAFDjD6nYaYQAAHhQ4w+roSnYdYQAAEhA4uJphAAAqEDi4m2AA
ACICQgAPDEIAA2MAAAR0A2AAAAowA9BCYQAACFHK//ZOdUiAZwABjgg4AAfC7GcAAAYGQAAfDEYAQGwAAXhI5/0gPgDQQCBJMjAAApJwAADmSVNBPwHQ8AAA
MAQGQADAMgAEQACQBkEAgDQ8AXCURTYCBEIAgAZDAHA4H0pEawAAGrH8AApanmUAABCx/AAKeK5kAAAGYAAAYLRoAAJuAABOtmgAAm0AAEawUG4AAECyUG0A
ADo6KAACBkUAcJpCPMUc6AAHHMY6KAAGAkX4ANpoAATaeLAaPMU6EAZFAHCaQDzFUkYMRgBAZwAAwlBIUcz/qGAAALjeR0X6ALo+MnAAawD/lkX6AS7Ux7Rq
AAJuAACCtlJtAAB8sGoABm4AAHSyagAEbQAAbH4HtGgAAm4AAE62aAACbQAARrBQbgAAQLJQbQAAOjooAAIGRQBwmkI8xRzoAAccxjooAAYCRfgA2mgABNp4
sBo8xToQBkUAcJpAPMVSRgxGAEBnAAAsUEhTR2sGUcz/pGAeUEpRzP98YBZQSlFEawhB6ABAYAD/bAZEAAnnTNDEYAAAAkzfBL9OdU51AAAAEAAwAFAAcACY
AMAA4AEAASABQAFgAYABmAG4AggCWAKoAvgDSANYA2ADcAN4A4ADkAOoA7ADuAPAA8gD0APYA+AD6APwA/gEAAQIBBAEGAQgBCgEMAQ4BEAEUARgBGgEcAR4
BIAEiASQBJgEoASoBLAEuATABMgE0ATY//8AgBpwAAAaYBrAHgAaoB34AAAAOAAQANAAAAD4AAABaAEwAjAAAAF4AoACoAAoAUgAAAA4ABABYAAAATAAAAFo
APgCmAAAAXACgAKAAUgBSAAAADgAIAFQADgAwAAQAWgAwAH4AAABcAIIAqAAAAFgAAAAOAAgAVAAKACoAAABYACoAbgAAAFwAfgCkAAQAWACoAKgATgBOAAA
ADgAEAEQABgAuAAQAWgAwAG4AAABeAH4AqAAGAFgAqACoAE4ATgACABgABABaACAAdgAAAF4AYACmAAAAXgCYAKgAEABcAAAAGAAGAFoAHABgAAAAXgB0AKY
AAABYAKQApgBOAFQAAAAYAAQAWgAcAHQAAABeAHIAlgAAAFoAlACmAAAAWgAAACAAAABYABwAYAAAAF4AYACWAAAAXACkAKQAEABOAAAAGAAEAFAAEABIAAA
AWgBCAH4AAABcAH4AqAAAAFgAAgAIAAIATgACAEAAAABcAEAAkgAAAF4AkgCiAAQAWgAAAAgAEABOAB4AkgACAFwAmACiAAQAWgACAB4ABgBYADIAhAAAAFw
AcgCaAAAAXACYAKIADgBaAAAADgAEAA4AAAAYAAQANgAAAAoANABaAAoAKgAAAFoAHAA6AAAAXgA6AEwAAABeAGAAdgAAAF4AfgCQAAAAXACMAKYAAABeAJY
AqAAQAFwAAAAOAAQADgAAABgABAAiAAAAAgAqAFoABgAOAFAAWAAQADAAAABaABwATAAAAF4AQgB0AAAAXgB0AIYAAgBcAIYAqAAAAF4AlgCoAE4AXAAGABg
ABAAOAAAABAAYAD4ABgAYAFAAWgAcADAAAABcACoAPgACAF4APgB+AAAAXgBuAIIAAgBeAIIAlgAAAFwAlACoAAAAXACeAKgATgBaAAQADgAAAA4AAAAYAAY
ARAAEAA4AUABcABgAMAAAAFgAHABMAAAAXgA6AG4AAABeAG4AfgAAAF4AggCWAAAAXACGAKgACABeAKAAqABOAFYAAgAYAAQADgAAAAYAGABEAAIAGABQAFo
AHAAuAAIAXAAwAEgAAABcAEwAdgAAAF4AcgCMAAAAXAB+AJYAAABeAJYAqAAAAFwAngCoAE4AXAAFQKUABkBaAAAAD8AbgFRACECeQALATMAtwKMAAkBVwAD
AF8ACADTABACFgAFAU8AXQKHABcBTwAvApUACAFpAAAA4AAIAV4AKAKGAAkBaAATAlwACgFpAAAADwBeALEBMgFCAVABWAEnATcBUAFYAR4BLgFPAVcBdwGH
AVABWAGAAZABUAFYAYoBmgFQAVgAbwB/ACcAzwBoAGgAQABoAGgAaABAAGgAaAB4AEAA0ABpAIEAJwDPAHAAgABAANAAaAB4AEAAuABoAHgAQAC4AGgAeABA
ALgAaACAACEAuQBwAIAAKADQAGgAeAAYAOAAcACAACgA0ABoAIAAKACwAIAAgADQANAAaAB4ACgAmABoAGgAuADQAGgAeAAoALgAaAB4AEAA0ABoAIAAIADQ
AGUAegAQAN4AVwBwABIAiwBrAHEAPQC0AGoAawBFANQAXQBdABcAFwBsAHwAHwDZAGYAeQBAAMMAjwCPAFoAWgCPAI8ARwBHAI8AjwA2ADYAjwCPAJYAlgCP
AI8ApQClAI8AjwC5ALnlQkH5AAEOZDIwIAIwMCAANCsAUGcGsUJqAkJANCsATmcGs0JrAkJBQkIUKwBn5EpEQgZCAEDUKwBoCDgAAcL+ZggIOAAGwvxnAlQC
SmsANGYI1CsAaAZCABDiQsHCw8LqgOqBDEcAAWYGSMBIwWAEwcfDx0prADRmFggrAAMAYmcONDi3qrRrAFJmBOJA4kHQawAo0msAKjQANgHFwsfD1oJIp8AA
NHzGzggrAAYAYmcE1PwDZBIrAGZIgdJBMDIQMgg4AATC/GcEMDwQAEJCFCsAaQg4AAHC/mYICDgABsL8ZwxUAgwCAB5vBBQ8AB4xwr8WMgLiSsTA6YJIQuVC
AkIAP0X5AAENdjHCvxwwAiQyIAAhwr8YDEAAPGwSCAEAAGcMIgIkMgAElIHigtSBCCsABgBjZwLmikprADRmDDA4t6qwawBSZgLigkyfAAO2gmIIN0AAKDdB
ACpKeNBYZkowOQDAAAgCQAB/Zj5OuQABV1oEQAAhDEAMAGwGTvkAAVd6FCsAckiC4krQQk65AAFXeggrAAAAcmcQCDgAALA/ZwhSQE75AAFXek51PysABEjn
/OA4KwAGawAAXGcAAFgCRPgAuWsABDgrAAYCRAf/JHwABd561eoABNhEuGoAAmwAADQ6MkACmnJAAOZNU0XU8kAAQkNCRDQrAAYCQgf/tGsACGYGYQDr0mAK
AjwA/k75AAFn9kzfBz83XwAETnU=
`

let block: Uint8Array | undefined
export const speedUpCode = (): Uint8Array => (block ??= Uint8Array.from(atob(BLOCK.replace(/\s/g, '')), (char) => char.charCodeAt(0)))
export const SPEED_UP_SIZE = 5240
const PIECES_AT = 9

const JSR = 0x4eb9
const JMP = 0x4ef9
const NOP = 0x4e71
const fromHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16))
const holds = (rom: Uint8Array, at: number, wanted: Uint8Array) => at >= 0 && at + wanted.length <= rom.length && wanted.every((byte, i) => rom[at + i] === byte)
const hooked = (rom: Uint8Array, piece: Piece, base: number) => readU16(rom, piece.at) === JMP && readU32(rom, piece.at + 2) === base + piece.entry
const originalOf = ({ block: from, size, original }: Carried) => (original ? fromHex(original) : speedUpCode().subarray(from, from + size))

// Where the block's own bytes may differ: what is carried, and which pieces are in.
let loose: Set<number> | undefined
function looseBytes(): Set<number> {
  if (loose) return loose
  loose = new Set([PIECES_AT])
  for (const { carried } of SPEED_UP_PIECES) for (const { block: at, size } of carried) for (let i = 0; i < size; i++) loose.add(at + i)
  return loose
}

// Where the speed-up is; null if it is not in, undefined where another version of it is.
export function speedUpAt(rom: Uint8Array): number | null | undefined {
  const code = speedUpCode()
  const marker = code.subarray(0, 8)
  for (let at = rom.indexOf(marker[0]); at >= 0; at = rom.indexOf(marker[0], at + 1)) {
    if (!holds(rom, at, marker)) continue
    const own = looseBytes()
    return at % 2 === 0 && at + code.length <= rom.length && code.every((byte, i) => byte === rom[at + i] || own.has(i)) ? at : undefined
  }
  return null
}

// Which of the pieces (by their number above) are in.
export function speedUpPiecesIn(rom: Uint8Array): number[] {
  const base = speedUpAt(rom)
  return typeof base === 'number' ? SPEED_UP_PIECES.flatMap((piece, i) => (hooked(rom, piece, base) ? [i] : [])) : []
}

// What a piece carries into the block from this ROM, or null where its routine is not the original.
function carriedFrom(rom: Uint8Array, piece: Piece): { at: number; bytes: Uint8Array }[] | null {
  const list: { at: number; bytes: Uint8Array }[] = []
  for (const place of piece.carried) {
    const now = rom.slice(place.at, place.at + place.size)
    if (place.call) {
      // As in the block already (pad 2's read is a bsr in the original, and a jsr there).
      if (holds(now, 0, originalOf(place))) continue
      if (readU16(now, 0) !== JSR) return null
      for (let i = 6; i < now.length; i += 2) if (readU16(now, i) !== NOP) return null
    }
    list.push({ at: place.block, bytes: now })
  }
  for (const [at, length, crc] of piece.original) {
    const now = rom.slice(at, at + length)
    for (const place of piece.carried) if (place.at >= at && place.at < at + length) now.set(originalOf(place), place.at - at)
    if (crc32(now) !== crc) return null
  }
  return list
}

// Puts the speed-up at `base`, whose room is unused: every piece this ROM allows. How many went in.
export function putSpeedUp(rom: Uint8Array, base: number): number {
  const code = speedUpCode().slice()
  code[PIECES_AT] = 0
  const pieces = SPEED_UP_PIECES.filter((piece, i) => {
    const carried = carriedFrom(rom, piece)
    if (!carried) return false
    for (const { at, bytes } of carried) code.set(bytes, at)
    code[PIECES_AT] |= 1 << i
    return true
  })
  for (const { at, old, entry } of pieces) {
    writeU16(rom, at, JMP)
    writeU32(rom, at + 2, base + entry)
    for (let i = 6; i < old.length / 2; i += 2) writeU16(rom, at + i, NOP)
  }
  rom.set(code, base)
  return pieces.length
}

// Takes it out: the routines' own starts back, and the block's room unused.
export function takeOutSpeedUp(rom: Uint8Array, base: number): void {
  for (const piece of SPEED_UP_PIECES) if (hooked(rom, piece, base)) rom.set(fromHex(piece.old), piece.at)
  rom.fill(0xff, base, base + SPEED_UP_SIZE)
}

// The ROM to look for the game's own code in: the ROM itself, or where the speed-up is in, a copy with it out (its
// jmps are over the code some readers know a routine by). Everything lies at the same places in both.
export function withoutSpeedUp(rom: Uint8Array): Uint8Array {
  const base = speedUpAt(rom)
  if (typeof base !== 'number') return rom
  const out = rom.slice()
  takeOutSpeedUp(out, base)
  return out
}

// Puts it in afresh where it is: what it copied from the ROM may have changed since (the crowd, a table's address).
export function refreshSpeedUp(rom: Uint8Array): void {
  const base = speedUpAt(rom)
  if (typeof base !== 'number') return
  takeOutSpeedUp(rom, base)
  putSpeedUp(rom, base)
}
