import { readU16, readU32, writeU16, writeU32 } from './bytes'
import { readGenesisRink, type RinkView } from './genesisrink'
import type { RomProject } from './rom'
import { claimSpace, releaseSpace } from './space'

// A colour for the benches' floor (NHL 94 on the Genesis). The floor around the seated players is see-through in the
// rink: the screen's backdrop shows there, the ice's colour, and no team colour is free to paint it (Match Viewer,
// 2026-11-29: colour 6 is every face's highlight). So the game draws sprites over it, in one of the rink's own colours,
// shaped to the floor's pixels, the seated players showing between them. As Match Viewer measured it (2026-11-29,
// retail; the test build 04763CAD played in three games, 1.6 million floor pixels all on the floor):
// - setvideo builds each frame's sprite list; the floor goes in last, after jsr Crowd_Noise ($15F00, here a jsr to the
//   added code, which calls Crowd_Noise first), so the referee, the arena animation (the standing bench players) and
//   everything else draw in front of it, and on a full list (63 sprites) it is the floor that waits. A bench line has
//   at most 15 sprites already (the limit is 16), and the floor adds one. In the faceoff close-up, whose big sprites
//   often fill the list, about 7% of the floor's pixels are missing on those frames.
// - Each sprite is placed as AddArenaAnimSprite places the bench animation's: x + $40 - Hpos ($BD1C), y - $80 + Vpos
//   ($BD18), for (x, y) on the rink picture drawGenesisRink draws; skipped off screen, and on the side-on scoreboard
//   (sflags $C2EC bit 7); the reverse rink's list in a reverse angle replay (sflags4 $C2F4 bit 4). The registers it
//   uses are setvideo's to spare (it saves them all on entry).
// - Its tiles go in video memory at $D000 (tile $680), between plane B's map and the sprite table, which nothing else
//   uses in play, the replays, the penalty's side-on view or the pause menu's screens; the period's end clears video
//   memory and runs setupice again, so setupice writes them, after setupTeamBlocksMap ($16AFA: bsr.w
//   setupTeamBlocksMap / move.w d4,(ExtraChars).w, here a jsr to the added code, which does both first).
// - The rink's own cells, priority bits and colours are not changed.
// Which pixels are floor: the see-through ones in the bench squares (columns 4-5, 42-43 on the reverse rink; rows
// 30-41 and 47-58), on the pixel rows that have some of the bench drawn (not the open rows at a bench's ends). They are
// read from the rink as the ROM is built, so a bench painted since keeps its floor.

const SETVIDEO_HOOK = { at: 0x15f00, original: [0x4e, 0xb9, 0x00, 0x0f, 0x6e, 0xbe] }
const SETUPICE_HOOK = { at: 0x16afa, original: [0x61, 0x00, 0x02, 0x1c, 0x31, 0xc4, 0xb0, 0x26] }
const OP_JSR = 0x4eb9
const OP_NOP = 0x4e71

const VRAM_TILE = 0x680
// Room for the worst case: every bench row cut apart (12 sprites a view), every square different (96 tiles, all of
// $D000-$DBFF). The original game's benches take 6 sprites a view and 20 tiles.
const MAX_SPRITES = 12
const MAX_TILES = 96
const ENTRY = 12
const BENCH_COLS: Record<RinkView, number[]> = { play: [4, 5], reverse: [42, 43] }
const BENCH_ROWS = [
  [30, 41],
  [47, 58],
]

const hex = (text: string) => text.replace(/\s+/g, '').match(/../g)!.map((pair) => parseInt(pair, 16))
const long = (value: number) => [value >>> 24, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]

// The added code: at 0 the frame's part (128 bytes), at 128 setupice's (50); the two jsr targets are the game's own
// (Crowd_Noise, setupTeamBlocksMap), read from the hooks. Then the lists (a count, then x, y, size << 8, attribute,
// width, height a sprite) and the tiles (a count of longs less one, then the tiles).
//   jsr Crowd_Noise / btst #7,(sflags).w / bne .x / lea PLAY(pc),a0 / btst #4,(sflags4).w / beq.s / lea REVERSE(pc),a0
//   move.w (a0)+,d3 / bra .next / .loop: cmpi.w #$40,d6 / bge .x / x, y, size, attribute, width, height to
//   d0, d1, d2, d4, d5, d7 (x + $40 - Hpos, y + Vpos - $80) / skip off screen (x $80-$17F, y $80-$15F) /
//   move.w d1,(a6)+ / move.b d6,d2 / move.w d2,(a6)+ / move.w d4,(a6)+ / move.w d0,(a6)+ / addq.w #1,d6 /
//   .next: dbf d3,.loop / .x: rts
//   jsr setupTeamBlocksMap / move.w d4,(ExtraChars).w / movem.l d0/a0-a1,-(sp) / lea TILES(pc),a0 / move.w (a0)+,d0 /
//   lea $C00004,a1 / move.w #$8F02,(a1) / move.l #$50000003,(a1) (write video memory at $D000) / subq.w #4,a1 /
//   move.l (a0)+,(a1) / dbf d0 / movem.l (sp)+,d0/a0-a1 / rts
const CODE_A = (crowdNoise: number) => [
  ...hex('4EB9'),
  ...long(crowdNoise),
  ...hex('0838 0007 C2EC 6600 0070 41FA 00A2 0838 0004 C2F4 6704 41FA 0128 3618 6000 0056'),
  ...hex('0C46 0040 6C00 0052 3018 0640 0040 9078 BD1C 3218 D278 BD18 0441 0080 3418 3818 3A18 3E18'),
  ...hex('0C40 0180 6C00 002A DA40 0C45 0080 6F00 0020 0C41 0160 6C00 0018 DE41 0C47 0080 6F00 000E'),
  ...hex('3CC1 1406 3CC2 3CC4 3CC0 5246 51CB FFAA 4E75'),
]
const CODE_B = (teamBlocks: number) => [
  ...hex('4EB9'),
  ...long(teamBlocks),
  ...hex('31C4 B026 48E7 80C0 41FA 0148 3018 43F9 00C0 0004 32BC 8F02 22BC 5000 0003 5949 2298 51C8 FFFC 4CDF 0301 4E75'),
]
const B_AT = 128
// The colour chosen, in the word after the code (the floor may have no pixels to show it by).
const COLOUR_AT = 178
const PLAY_AT = 180
const REVERSE_AT = PLAY_AT + 2 + MAX_SPRITES * ENTRY
const TILES_AT = REVERSE_AT + 2 + MAX_SPRITES * ENTRY
const SIZE = TILES_AT + 2 + MAX_TILES * 32

interface Sprite {
  x: number
  y: number
  across: number
  down: number
  tile: number
  flip: boolean
}

// The penalty boxes, with "and the penalty boxes' floor" (a league user's boxes showed the ice, 2026-11-30): play
// columns 42-43, reverse 4-5, rows 38-42 and 49-53; the stands are on the other side from the benches'.
const BOX_COLS: Record<RinkView, number[]> = { play: [42, 43], reverse: [4, 5] }
const BOX_ROWS = [
  [38, 42],
  [49, 53],
]
// The colour word's bit for the boxes too (a floor put in before has it clear: the benches only).
const BOXES_BIT = 0x8000

// The floor's pixels of one view's rink, a bench (and with `boxes`, a penalty box) at a time: 16 pixels across.
function floorMasks(rom: Uint8Array, view: RinkView, boxes = false): { x: number; y: number; mask: boolean[][] }[] | null {
  const rink = readGenesisRink(rom, view)
  if (!rink || rink.height < 59 || rink.width <= Math.max(BENCH_COLS[view][1], BOX_COLS[view][1]) + 1) return null
  const pixel = (cx: number, cy: number, x: number, y: number) => {
    const word = rink.words[cy * rink.width + cx]
    const [px, py] = [word & 0x800 ? 7 - x : x, word & 0x1000 ? 7 - y : y]
    const byte = rom[rink.tilesAt + (word & 0x7ff) * 32 + py * 4 + (px >> 1)]
    return px & 1 ? byte & 15 : byte >> 4
  }
  const areas = [
    { cols: BENCH_COLS[view], rows: BENCH_ROWS, standsLeft: view === 'play' },
    ...(boxes ? [{ cols: BOX_COLS[view], rows: BOX_ROWS, standsLeft: view !== 'play' }] : []),
  ]
  return areas.flatMap(({ cols, rows, standsLeft }) => {
    // The pixel just outside the bench or box, on the side away from the ice (the stands' side).
    const [outCol, outX] = standsLeft ? [cols[0] - 1, 7] : [cols[1] + 1, 0]
    return rows.map(([first, last]) => {
      const mask: boolean[][] = []
      for (let y = 0; y < (last - first + 1) * 8; y++) {
        const row = Array.from({ length: cols.length * 8 }, (_, x) => pixel(cols[x >> 3], first + (y >> 3), x & 7, y & 7))
        // A row with some of the bench drawn; or one see-through all across that a wall closes off on the stands'
        // side (a league's grey wall below the bench: a league user found that strip left as ice, 2026-11-29). In
        // the original game such rows are the open walkway between the benches, left as they are.
        const drawn = row.some((c) => c !== 0) || pixel(outCol, first + (y >> 3), outX, y & 7) !== 0
        mask.push(row.map((c) => drawn && c === 0))
      }
      return { x: cols[0] * 8, y: first * 8, mask }
    })
  })
}

// The sprites and tiles for both views: each bench cut into pieces at most 4 squares down, as wide as their floor
// needs; a piece the same as one already made, or its mirror image (the reverse rink's), uses its tiles.
function layout(rom: Uint8Array, colour: number, boxes = false): { lists: Record<RinkView, Sprite[]>; tiles: number[][] } | null {
  const tiles: number[][] = []
  const pieces = new Map<string, number>()
  const lists: Record<RinkView, Sprite[]> = { play: [], reverse: [] }
  for (const view of ['play', 'reverse'] as const) {
    const benches = floorMasks(rom, view, boxes)
    if (!benches) return null
    for (const bench of benches) {
      const down = bench.mask.length / 8
      const filled = (sx: number, sy: number) => bench.mask.slice(sy * 8, sy * 8 + 8).some((row) => row.slice(sx * 8, sx * 8 + 8).some(Boolean))
      for (let sy = 0; sy < down; ) {
        if (![0, 1].some((sx) => filled(sx, sy))) {
          sy++
          continue
        }
        let rows = 1
        while (rows < 4 && sy + rows < down && [0, 1].some((sx) => filled(sx, sy + rows))) rows++
        const used = [0, 1].filter((sx) => Array.from({ length: rows }, (_, k) => filled(sx, sy + k)).some(Boolean))
        const [left, across] = [used[0], used[used.length - 1] - used[0] + 1]
        const shape = (mirror: boolean) =>
          Array.from({ length: rows * 8 }, (_, y) => Array.from({ length: across * 8 }, (_, x) => (bench.mask[sy * 8 + y][left * 8 + (mirror ? across * 8 - 1 - x : x)] ? '1' : '0')).join('')).join('/') +
          `:${across}x${rows}`
        const [key, mirrored] = [shape(false), shape(true)]
        let tile = pieces.get(key)
        let flip = false
        if (tile === undefined && pieces.has(mirrored)) [tile, flip] = [pieces.get(mirrored)!, true]
        if (tile === undefined) {
          tile = tiles.length
          pieces.set(key, tile)
          // Column after column, as the video chip reads a sprite's squares.
          for (let tx = 0; tx < across; tx++) {
            for (let ty = 0; ty < rows; ty++) {
              const bytes = new Array<number>(32).fill(0)
              for (let y = 0; y < 8; y++) {
                for (let x = 0; x < 8; x++) {
                  if (bench.mask[(sy + ty) * 8 + y][(left + tx) * 8 + x]) bytes[y * 4 + (x >> 1)] |= x & 1 ? colour & 15 : (colour & 15) << 4
                }
              }
              tiles.push(bytes)
            }
          }
        }
        lists[view].push({ x: bench.x + left * 8, y: bench.y + sy * 8, across, down: rows, tile, flip })
        sy += rows
      }
    }
  }
  // No see-through floor left (benches painted solid since): no sprites, and one blank tile, as setupice's loop writes
  // at least one.
  if (tiles.length === 0) tiles.push(new Array<number>(32).fill(0))
  if (tiles.length > MAX_TILES || lists.play.length > MAX_SPRITES || lists.reverse.length > MAX_SPRITES) return null
  return { lists, tiles }
}

// The lists and tiles for the rink as it is; where it cannot be laid out (benches redrawn past the room), none, so no
// stale floor shows over what is drawn now. False then.
// With `boxes`, the penalty boxes' floor too where it fits in the room (12 sprites a view, 96 tiles), else the
// benches' only (and the colour word says so).
function writeData(rom: Uint8Array, at: number, colour: number, boxes = false): boolean {
  const withBoxes = boxes ? layout(rom, colour, true) : null
  const laid = withBoxes ?? layout(rom, colour)
  const made = laid ?? { lists: { play: [], reverse: [] }, tiles: [new Array<number>(32).fill(0)] }
  writeU16(rom, at + COLOUR_AT, colour | (withBoxes ? BOXES_BIT : 0))
  for (const [view, start] of [
    ['play', PLAY_AT],
    ['reverse', REVERSE_AT],
  ] as const) {
    const list = made.lists[view]
    rom.fill(0, at + start, at + start + 2 + MAX_SPRITES * ENTRY)
    writeU16(rom, at + start, list.length)
    list.forEach((s, i) => {
      const e = at + start + 2 + i * ENTRY
      writeU16(rom, e, s.x)
      writeU16(rom, e + 2, s.y)
      writeU16(rom, e + 4, (((s.across - 1) << 2) | (s.down - 1)) << 8)
      writeU16(rom, e + 6, ((colour >> 4) << 13) | (s.flip ? 0x800 : 0) | (VRAM_TILE + s.tile))
      writeU16(rom, e + 8, s.across * 8)
      writeU16(rom, e + 10, s.down * 8)
    })
  }
  rom.fill(0, at + TILES_AT, at + SIZE)
  writeU16(rom, at + TILES_AT, made.tiles.length * 8 - 1)
  made.tiles.forEach((bytes, i) => rom.set(bytes, at + TILES_AT + 2 + i * 32))
  return laid !== null
}

const isAt = (rom: Uint8Array, at: number, bytes: number[]) => at + bytes.length <= rom.length && bytes.every((b, i) => rom[at + i] === b)

// Where the added code is; null where the hooks are the original game's; undefined where they are neither.
function placed(rom: Uint8Array): number | null | undefined {
  if (isAt(rom, SETVIDEO_HOOK.at, SETVIDEO_HOOK.original) && isAt(rom, SETUPICE_HOOK.at, SETUPICE_HOOK.original)) return null
  if (rom.length < SETUPICE_HOOK.at + 8 || readU16(rom, SETVIDEO_HOOK.at) !== OP_JSR || readU16(rom, SETUPICE_HOOK.at) !== OP_JSR || readU16(rom, SETUPICE_HOOK.at + 6) !== OP_NOP) return undefined
  const at = readU32(rom, SETVIDEO_HOOK.at + 2)
  if (readU32(rom, SETUPICE_HOOK.at + 2) !== at + B_AT || at + SIZE > rom.length) return undefined
  return isAt(rom, at, CODE_A(readU32(rom, at + 2))) && isAt(rom, at + B_AT, CODE_B(readU32(rom, at + B_AT + 2))) ? at : undefined
}

// The colour chosen. A ROM saved by the first build of this (24eefaa, 29 November 2026) has no colour word: there it
// is read from the first sprite's palette line and the tiles' first drawn pixel (the review of 2026-11-29).
function colourAt(rom: Uint8Array, at: number): number {
  const word = readU16(rom, at + COLOUR_AT) & ~BOXES_BIT
  if (word) return word
  const line = readU16(rom, at + PLAY_AT + 2 + 6) >> 13
  for (let i = at + TILES_AT + 2; i < at + SIZE; i++) {
    if (rom[i] >> 4) return (line << 4) | (rom[i] >> 4)
    if (rom[i] & 15) return (line << 4) | (rom[i] & 15)
  }
  return 0
}

// The rink colour (1-15 or 17-31) the benches' floor is drawn in, null for none (the original game's see-through
// floor), or undefined where this ROM cannot have one (not NHL 94 on the Genesis, or other code where it hooks in).
export function readGreyFloor(project: Pick<RomProject, 'game' | 'bytes'>): number | null | undefined {
  if (project.game.platform !== 'genesis' || project.game.edition === 95) return undefined
  const at = placed(project.bytes)
  if (at === undefined || !floorMasks(project.bytes, 'play') || !floorMasks(project.bytes, 'reverse')) return undefined
  return at === null ? null : colourAt(project.bytes, at)
}

// The floor's room in the sprite list (Match Viewer, 2026-11-30, from a league user's clip): setvideo's routines stop
// adding sprites at $40 in d6 (63 sprites), and the floor goes last, so with the bench players standing up (27 and 30
// pieces in the animation's two biggest frames) and the players, the whole floor of both benches went for about 20
// frames at a time. So room for it is kept: setvideo's jsr AddArenaAnimSprite ($15EF2) calls code that counts the
// floor sprites on screen this frame (the floor code's own test and list) and keeps $40 less that count at $FFF9A0
// (RAM the game never writes, Match Viewer: $FFE000-$FFFEBF), then goes on to AddArenaAnimSprite; and the caps of
// AddArenaAnimSprite ($FD7F6, $FD886) and showcrowd ($1625A, $162EA), cmp.w #$40,d6, compare with that word instead.
// A full frame then drops up to 6 small pieces of the visitors' standing players (listed last) rather than the floor.
// The caps before them (showzam's, $16178 and $161BC) stay. Only where all five places are as the original game has
// them (or as this has made them).
const CAP_HOOK = { at: 0x15ef2, original: [0x4e, 0xb9, 0x00, 0x0f, 0xd7, 0x8a] }
const CAP_SITES = [0xfd7f6, 0xfd886, 0x1625a, 0x162ea]
const CAP_ORIGINAL = [0xbc, 0x7c, 0x00, 0x40]
const FLOOR_CAP_RAM = 0xf9a0
const CAP_HACKED = [0xbc, 0x78, FLOOR_CAP_RAM >> 8, FLOOR_CAP_RAM & 0xff]
//   movem.l d0-d7/a0,-(sp) / moveq #0,d2 / btst #7,(sflags).w / bne .store / lea PLAY,a0 / btst #4,(sflags4).w /
//   beq.s / lea REVERSE,a0 / move.w (a0)+,d3 / bra .next / .loop: x + $40 - Hpos, y + Vpos - $80, width, height (as
//   the floor code) / on screen: addq.w #1,d2 / .next: dbf d3,.loop / .store: move.w #$40,d0 / sub.w d2,d0 /
//   move.w d0,(FloorCap).w / movem.l (sp)+,d0-d7/a0 / jmp AddArenaAnimSprite
const CODE_CAP = (play: number, reverse: number, arena: number) => [
  ...hex('48E7 FF80 7400 0838 0007 C2EC 6654 41F9'),
  ...long(play),
  ...hex('0838 0004 C2F4 6706 41F9'),
  ...long(reverse),
  ...hex('3618 6038 3018 0640 0040 9078 BD1C 3218 D278 BD18 0441 0080 5848 3A18 3E18'),
  ...hex('0C40 0180 6C18 DA40 0C45 0080 6F10 0C41 0160 6C0A DE41 0C47 0080 6F02 5242 51CB FFC6'),
  ...hex('303C 0040 9042 31C0'),
  ...[FLOOR_CAP_RAM >> 8, FLOOR_CAP_RAM & 0xff],
  ...hex('4CDF 01FF 4EF9'),
  ...long(arena),
]
const CAP_SIZE = CODE_CAP(0, 0, 0).length
// Where the cap code is (its lists those of the floor at `at`): null where the five places are the original game's,
// undefined where they are neither.
function capPlaced(rom: Uint8Array, at: number): number | null | undefined {
  if (isAt(rom, CAP_HOOK.at, CAP_HOOK.original) && CAP_SITES.every((s) => isAt(rom, s, CAP_ORIGINAL))) return null
  if (readU16(rom, CAP_HOOK.at) !== OP_JSR || !CAP_SITES.every((s) => isAt(rom, s, CAP_HACKED))) return undefined
  const code = readU32(rom, CAP_HOOK.at + 2)
  if (code + CAP_SIZE > rom.length) return undefined
  return isAt(rom, code, CODE_CAP(at + PLAY_AT, at + REVERSE_AT, readU32(rom, code + CAP_SIZE - 4))) ? code : undefined
}
// The cap code put in for the floor at `at`, where the places are the original game's; `inPlace`: only where the ROM
// need not grow (as a ROM is built). The ROM, or a larger copy.
function withCap(rom: Uint8Array, at: number, inPlace: boolean): Uint8Array {
  if (capPlaced(rom, at) !== null) return rom
  const claimed = claimSpace(rom, CAP_SIZE + 1, true, inPlace)
  if (!claimed || (inPlace && claimed.rom !== rom)) return rom
  const out = claimed.rom
  const code = claimed.at + (claimed.at & 1)
  out.set(CODE_CAP(at + PLAY_AT, at + REVERSE_AT, readU32(out, CAP_HOOK.at + 2)), code)
  writeU32(out, CAP_HOOK.at + 2, code)
  for (const site of CAP_SITES) out.set(CAP_HACKED, site)
  return out
}
function withoutCap(rom: Uint8Array, at: number): void {
  const code = capPlaced(rom, at)
  if (code === null || code === undefined) return
  writeU32(rom, CAP_HOOK.at + 2, readU32(rom, code + CAP_SIZE - 4))
  for (const site of CAP_SITES) rom.set(CAP_ORIGINAL, site)
  releaseSpace(rom, [{ start: code, end: code + CAP_SIZE }])
}
// Whether this ROM keeps the floor's room in the sprite list (for tests and the reference).
export function greyFloorCapped(rom: Uint8Array): boolean {
  const at = placed(rom)
  return typeof at === 'number' && typeof capPlaced(rom, at) === 'number'
}

// Whether this ROM's benches can have a floor colour (the hooks the original game's or this code, both rinks laid out
// as the original game's).
export const greyFloorPossible = (rom: Uint8Array): boolean => placed(rom) !== undefined && floorMasks(rom, 'play') !== null && floorMasks(rom, 'reverse') !== null

// Whether the floor covers the penalty boxes' too (false where there is no floor).
export function readGreyFloorBoxes(project: Pick<RomProject, 'game' | 'bytes'>): boolean {
  if (readGreyFloor(project) === undefined) return false
  const at = placed(project.bytes)
  return typeof at === 'number' && (readU16(project.bytes, at + COLOUR_AT) & BOXES_BIT) !== 0
}

// The ROM with the floor in `colour` (a rink colour, 1-15 or 17-31), or as the original game has it (null); `boxes`:
// the penalty boxes' floor too, or not (left out: as the ROM has it).
export function withGreyFloor(rom: Uint8Array, colour: number | null, boxes?: boolean): Uint8Array {
  const at = placed(rom)
  if (at === undefined) throw new Error('This ROM cannot have a colour for the benches’ floor.')
  const withBoxes = boxes ?? (typeof at === 'number' && (readU16(rom, at + COLOUR_AT) & BOXES_BIT) !== 0)
  let out: Uint8Array = rom.slice()
  if (colour === null) {
    if (at === null) return out
    withoutCap(out, at)
    out.set(SETVIDEO_HOOK.original, SETVIDEO_HOOK.at)
    out.set(SETUPICE_HOOK.original, SETUPICE_HOOK.at)
    releaseSpace(out, [{ start: at, end: at + SIZE }])
    return out
  }
  if ((colour & 15) === 0 || colour < 1 || colour > 31) throw new Error('The floor takes one of the rink’s colours.')
  let code = at
  if (code === null) {
    // An even address, as 68000 code must be.
    const claimed = claimSpace(out, SIZE + 1, true)
    if (!claimed) throw new Error('There is no room left in this ROM for the benches’ floor.')
    out = claimed.rom
    code = claimed.at + (claimed.at & 1)
    const crowdNoise = readU32(out, SETVIDEO_HOOK.at + 2)
    const teamBlocks = SETUPICE_HOOK.at + 2 + ((readU16(out, SETUPICE_HOOK.at + 2) << 16) >> 16)
    out.fill(0, code, code + SIZE)
    out.set(CODE_A(crowdNoise), code)
    out.set(CODE_B(teamBlocks), code + B_AT)
    writeU16(out, SETVIDEO_HOOK.at, OP_JSR)
    writeU32(out, SETVIDEO_HOOK.at + 2, code)
    writeU16(out, SETUPICE_HOOK.at, OP_JSR)
    writeU32(out, SETUPICE_HOOK.at + 2, code + B_AT)
    writeU16(out, SETUPICE_HOOK.at + 6, OP_NOP)
  }
  if (!writeData(out, code, colour, withBoxes)) throw new Error('The benches’ floor could not be laid out on this rink.')
  if (withBoxes && !(readU16(out, code + COLOUR_AT) & BOXES_BIT)) throw new Error('The penalty boxes’ floor does not fit with the benches’ in the room the floor has (12 sprites a rink).')
  return withCap(out, code, false)
}

// The floor made again from the rink as it is now (a picture imported, a bench painted since), in place: as the ROM
// is built. Nothing where there is no floor.
export function refreshGreyFloor(rom: Uint8Array): void {
  const at = placed(rom)
  if (at === undefined || at === null) return
  const colour = colourAt(rom, at)
  if (colour) writeData(rom, at, colour, (readU16(rom, at + COLOUR_AT) & BOXES_BIT) !== 0)
  // A floor put in before the cap code (30 November 2026) gets it, where there is room without growing the ROM.
  withCap(rom, at, true)
}
