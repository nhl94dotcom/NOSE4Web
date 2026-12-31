import { readU32, writeU32 } from './bytes'
import { snesCreditsBytes, snesCreditsFit } from './snescredits'

// The credits the Genesis game rolls on its title screen (smozoma's forum
// post, "HOWTO: Edit the game credits"). The title code loads their address
// with movea.l #credits,a1 at $FF224. Each line is a word, its length plus 2,
// then its text, padded with a 00 to an even length (shown as a space); an
// empty line is 0002 alone. A page ends with 0004 FF00, which pauses about a
// second, and two page ends in a row end the credits. In the original game
// they fill $5776 to $5B1C, 934 bytes, with a table straight after, so an
// edit has to fit that room. "$" is the copyright sign in the game's font.
// NOSE's roster space expansion moves them to the end of the ROM, with no
// room to spare, and repoints the game at them; they are found either way.
// The title code prints the first page from there, then loads the rest with
// a second movea.l #CreditsPages,a1 at $FF290, which has to point just past
// the first page's end: when the first page changes length it is moved too,
// or the game reads the pages from the middle of a line and crashes. Every
// page needs a line, and there must be a page after the first, or the game
// prints a page end as a line, whose $FF is a print command.

export interface Credits {
  // Each page's lines, as shown. On the SNES a page is one credit title, then its names.
  pages: string[][]
  // How many bytes they may take.
  room: number
  // The SNES game's credits (snescredits.ts); the Genesis game's otherwise.
  format?: 'snes'
}

const POINTER_CODE_AT = 0xff224
const POINTER_CODE = [0x22, 0x7c]
const PAGES_POINTER_CODE_AT = 0xff290
// The original game's place and room; a ROM that keeps them there keeps the room.
const ORIGINAL_AT = 0x5776
const ORIGINAL_ROOM = 0x3a6
const PAGE_END = [0x00, 0x04, 0xff, 0x00]
// The longest line the original game has, and the most lines on one of its
// pages: what the editor suggests. Some ROMs have more, so neither is a limit.
export const CREDITS_LINE_LENGTH = 25
export const CREDITS_PAGE_LINES = 4
// The letters a line may hold: the game's font has the printable ASCII ones.
export const creditsText = (text: string) => /^[\x20-\x7e]*$/.test(text)

const isPageEnd = (rom: Uint8Array, at: number) => PAGE_END.every((byte, i) => rom[at + i] === byte)

// The credits in a Genesis ROM, or null where they are not found as the original game has them.
export function parseCredits(rom: Uint8Array): Credits | null {
  const found = locateCredits(rom)
  return found && { pages: found.pages, room: found.room }
}

// Where in the ROM the credits start, for the roster space expansion that moves them.
export const creditsAt = (rom: Uint8Array) => locateCredits(rom)?.at ?? null

// `secondPageAt` is where the second page starts as the ROM has it (a line may carry more padding than the editor writes).
function locateCredits(rom: Uint8Array): (Credits & { at: number; secondPageAt: number }) | null {
  if (rom[POINTER_CODE_AT] !== POINTER_CODE[0] || rom[POINTER_CODE_AT + 1] !== POINTER_CODE[1]) return null
  const at = (rom[POINTER_CODE_AT + 2] << 24) | (rom[POINTER_CODE_AT + 3] << 16) | (rom[POINTER_CODE_AT + 4] << 8) | rom[POINTER_CODE_AT + 5]
  if (at <= 0 || at >= rom.length) return null
  const pages: string[][] = []
  let page: string[] = []
  let o = at
  let secondPageAt = -1
  // No credits run longer than this; anything else is not credits.
  const limit = Math.min(rom.length, at + 0x2000)
  while (o + 4 <= limit) {
    if (isPageEnd(rom, o)) {
      pages.push(page)
      page = []
      o += 4
      if (secondPageAt < 0) secondPageAt = o
      if (isPageEnd(rom, o)) {
        const used = o + 4 - at
        const room = at === ORIGINAL_AT ? Math.max(ORIGINAL_ROOM, used) : used
        return pages.length > 0 ? { pages, at, room, secondPageAt } : null
      }
      continue
    }
    const length = (rom[o] << 8) | rom[o + 1]
    if (length < 2 || length > 2 + 64 || length % 2 !== 0 || o + length > limit) return null
    const text = String.fromCharCode(...rom.subarray(o + 2, o + length)).replace(/\0+$/, '')
    if (!creditsText(text)) return null
    page.push(text)
    o += length
  }
  return null
}

// The bytes credits take: each line padded to an even length, each page's end, and the final end.
export function creditsBytes(pages: string[][]): Uint8Array {
  const out: number[] = []
  for (const page of pages) {
    for (const line of page) {
      const padded = line.length % 2 === 0 ? line : `${line}\0`
      out.push(0, padded.length + 2, ...Array.from(padded, (char) => char.charCodeAt(0)))
    }
    out.push(...PAGE_END)
  }
  out.push(...PAGE_END)
  return Uint8Array.from(out)
}

// How many bytes they take, in either game's format.
export const creditsUsed = (credits: Credits) => (credits.format === 'snes' ? snesCreditsBytes(credits.pages) : creditsBytes(credits.pages).length)

// Writes the credits in their room, the rest of the room filled with 00. They
// are left as they are if they do not fit or hold what the font cannot show.
export function writeCredits(rom: Uint8Array, credits: Credits): boolean {
  const found = locateCredits(rom)
  if (!found || !creditsFit({ ...credits, room: found.room })) return false
  // The second pointer, to the pages after the first: moved with the first page's end.
  const pagesAt = found.at + creditsBytes(credits.pages.slice(0, 1)).length - PAGE_END.length
  const pointerAt = pagesPointerAt(rom)
  if (pointerAt === null && pagesAt !== found.at + creditsBytes(found.pages.slice(0, 1)).length - PAGE_END.length) return false
  rom.fill(0, found.at, found.at + found.room)
  rom.set(creditsBytes(credits.pages), found.at)
  if (pointerAt !== null) writeU32(rom, pointerAt, pagesAt)
  return true
}

// Where the second pointer is: in the movea.l at $FF290, or, where a jmp there goes to added code that shows its own
// pages first (Match Viewer's own ROM Bot ROMs), in the movea.l that code ends with, before its jmp back to $FF296.
// Null where neither is found.
const PAGES_CODE_AFTER = [0x4e, 0xf9, 0x00, 0x0f, 0xf2, 0x96]
const PAGES_CODE_MOST = 0x200
export function pagesPointerAt(rom: Uint8Array): number | null {
  const has = (at: number, wanted: number[]) => wanted.every((byte, i) => rom[at + i] === byte)
  if (has(PAGES_POINTER_CODE_AT, POINTER_CODE)) return PAGES_POINTER_CODE_AT + 2
  if (!has(PAGES_POINTER_CODE_AT, [0x4e, 0xf9])) return null
  const code = readU32(rom, PAGES_POINTER_CODE_AT + 2)
  for (let at = code; at < code + PAGES_CODE_MOST; at += 2) if (has(at, POINTER_CODE) && has(at + 6, PAGES_CODE_AFTER)) return at + 2
  return null
}

// Points the second pointer just past the first page where it points anywhere
// else: a ROM whose first page an earlier NOSE4Web changed the length of. True
// if it was moved.
export function repairCreditsPointer(rom: Uint8Array): boolean {
  const found = locateCredits(rom)
  const pointerAt = pagesPointerAt(rom)
  if (!found || pointerAt === null) return false
  // Where the first page ends as the ROM has it, not as the editor would write it again.
  const pagesAt = found.secondPageAt
  if (readU32(rom, pointerAt) === pagesAt) return false
  writeU32(rom, pointerAt, pagesAt)
  return true
}

// The longest line the credits can hold, as they are read back (locateCredits): longer, the credits were written but
// could not be read again (the review of 2026-12-22).
export const CREDITS_LONGEST_LINE = 64

export function creditsFit(credits: Credits): boolean {
  if (credits.format === 'snes') return snesCreditsFit(credits)
  return (
    credits.pages.length >= 2 &&
    credits.pages.every((page) => page.length > 0 && page.every((line) => creditsText(line) && line.length <= CREDITS_LONGEST_LINE)) &&
    creditsBytes(credits.pages).length <= credits.room
  )
}
