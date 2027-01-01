// Finding unused room at the end of a ROM for data the editor moves there.
//
// Other tools use that room too. Hack programs add their own code to it, at
// the start of whatever is still unused, and the game then depends on that
// code staying exactly where it was put. So room is only ever taken from
// beyond the last thing in the ROM, and nothing already there is moved.

const UNUSED = 0xff
// Left between what is already in the ROM and what is added, so that the two
// are easy to tell apart and a last unused-looking byte of the one is not
// taken for room by the other.
const GAP = 4

// Room is found after the last byte that is not $FF, so data whose last bytes were $FF (a table of $FFFF entries,
// tiles in colour 15) looked like room, and the next thing claimed went over them (the review of 2026-12-22: arena
// colours, then goal sounds, on CDL Season 12). Room for such data that NOSE's end mark does not follow is followed by
// END_TAG, which goes with it when it is given back (releaseSpace). Room claimed before had none. Code a hack adds has
// none: it lies where smozROM puts it, and is taken out by its own length.
const END_TAG = [0x4e, 0x34, 0x4e, 0x44] // 'N4ND'
// Where room whose data ends at `end` really ends: past its END_TAG, where it has one. Some claim a little more than
// their data ends up using (the head bleeding's room is a tile short of its tiles' even start), so the tag is looked
// for a short way on past unused bytes.
const TAG_SEARCH = 64
export function endAfter(rom: Uint8Array, end: number): number {
  for (let at = end; at <= end + TAG_SEARCH && at + END_TAG.length <= rom.length; at++) {
    if (END_TAG.every((b, i) => rom[at + i] === b)) return at + END_TAG.length
    if (rom[at] !== UNUSED) break
  }
  return end
}

// The largest a ROM may grow to. The game keeps its save memory (records,
// settings) at $200001, just past 2 MB, and reads and writes it there
// directly; in a larger ROM the console reads the ROM there instead, so saves
// stop working, unless the game is changed to switch the save memory in
// through the cartridge's mapper ($A130F1) around each use, as EVO does. (The
// disassembly's docs/EXPANDING_THE_ROM.md.) Until NOSE4Web can make that
// change, a ROM grows to 2 MB and no further.
export const LARGEST_ROM = 0x200000

// chaos's fighting patch makes a ROM of 3 MB that has had that change, with
// its save memory switching code at $1F9A00 and its own code from 2 MB. What
// NOSE4Web adds to a 3 MB ROM goes below that code, so that none of it is ever
// where the save memory is switched in. (EVO's 4 MB has its own arrangement,
// and is left as it was.)
const FIGHT_ROM = 0x300000
const SWITCHED_BELOW = 0x1f9a00

// Said where a ROM has no room left because it is as large as it may be.
export function fullRomReason(rom: Uint8Array): string {
  if (rom.length === FIGHT_ROM) return ' The room under 2 MB is full, and NOSE4Web adds nothing past it: that part is for the fighting patch.'
  return rom.length >= LARGEST_ROM
    ? ' It is 2 MB, the largest a ROM can be while the game can still save its records, which it keeps just past 2 MB.'
    : ''
}

// Room for `size` bytes at the end of the ROM: a copy of the ROM, made larger
// if it has to be, and where in it the room starts. Null if there is no room
// and the file cannot grow. Code a hack adds goes after the end mark, which
// stays where it is, as the hack program smozROM leaves it: `keepMark`.
// With `inPlace`, a ROM that does not have to grow is changed and given back
// itself, for a caller working on a copy of its own; otherwise a new copy.
// The editor's data (`ended`, the default but for code a hack adds, `keepMark`, which has to lie where smozROM puts it,
// one piece after another) is followed by END_TAG where the mark does not follow it.
export function claimSpace(rom: Uint8Array, size: number, keepMark = false, inPlace = false, ended = !keepMark): { rom: Uint8Array; at: number } | null {
  if (rom.length === FIGHT_ROM) return claimBelow(rom, size, SWITCHED_BELOW, inPlace, ended) ?? claimInside94(rom, size, inPlace, ended)
  let last = rom.length - 1
  while (last >= 0 && rom[last] === UNUSED) last--
  // NOSE marks the end of the used part of a ROM it has edited. Where that
  // mark is the very last thing in the ROM, it is moved to follow the new
  // data, as NOSE would move it. Where something follows the mark, that is
  // another tool's work, and the mark is left where it is.
  const marked = !keepMark && last >= 1 && rom[last - 1] === 0x60 && rom[last] === 0xfe
  // The room always starts at an even address: the 68000 reads code and words only there (an odd one is an address
  // error). A mark at an odd address leaves its first byte unused and the room starts after it.
  const odd = marked && (last - 1) % 2 === 1
  const at = marked ? last - 1 + (odd ? 1 : 0) : last + 1 + ((last + 1) % 2) + GAP
  // What follows the room: the mark, moved, or END_TAG.
  const after = marked ? [0x60, 0xfe] : ended ? END_TAG : []
  const needed = at + size + after.length
  let length = rom.length
  // 512 KB to 1 MB, and 1 MB or 1.5 MB (Match Viewer's own ROM Bot ROMs) to 2 MB.
  if (needed > length) length = length === 0x80000 ? 0x100000 : length === 0x100000 || length === 0x180000 ? LARGEST_ROM : 0
  if (needed > length) return claimInside94(rom, size, inPlace, ended)
  if (inPlace && length === rom.length) {
    if (odd) rom[at - 1] = UNUSED
    rom.set(after, at + size)
    return { rom, at }
  }
  const grown = new Uint8Array(length).fill(UNUSED)
  grown.set(rom)
  if (odd) grown[at - 1] = UNUSED
  grown.set(after, at + size)
  return { rom: grown, at }
}

// Room for `size` bytes after the last used byte below `limit`, in a ROM that is not to grow (followed by END_TAG
// where `ended`).
function claimBelow(rom: Uint8Array, size: number, limit: number, inPlace = false, ended = false): { rom: Uint8Array; at: number } | null {
  let last = limit - 1
  while (last >= 0 && rom[last] === UNUSED) last--
  const at = last + 1 + ((last + 1) % 2) + GAP
  const after = ended ? END_TAG : []
  if (at + size + after.length > limit) return null
  const out = inPlace ? rom : rom.slice()
  out.set(after, at + size)
  return { rom: out, at }
}

// Room for `size` bytes in an NHL 94 Genesis ROM whose end is another tool's, as Adam Catalyst's 2025 Edition has it
// (25 KB unused at $1F9174, then its own code and colours to 2 MB): at the start of the last long run of unused bytes
// under 2 MB, past the place of the fighting patch's save memory switching, so that the patch can still go in. Only
// there, not in earlier runs: those can be the room a team's players grow into. Null where there is no such run.
const SWITCH_END = 0x1f9c00
const INSIDE_RUN = 0x1000
const CODE_94 = [...'GM T-50656'].map((char) => char.charCodeAt(0))
const TEAMS_94 = { table: 0x30e, most: 34, room: 0x1000 }
function claimInside94(rom: Uint8Array, size: number, inPlace: boolean, ended: boolean): { rom: Uint8Array; at: number } | null {
  if (rom.length < LARGEST_ROM || rom.length > FIGHT_ROM || !CODE_94.every((b, i) => rom[0x180 + i] === b)) return null
  let end = LARGEST_ROM
  let start = end
  for (;;) {
    while (end > SWITCH_END && rom[end - 1] !== UNUSED) end--
    start = end
    while (start > SWITCH_END && rom[start - 1] === UNUSED) start--
    if (end - start >= INSIDE_RUN) break
    if (start <= SWITCH_END) return null
    end = start
  }
  const at = start + (start % 2) + GAP
  const after = ended ? END_TAG : []
  if (at + size + after.length + GAP > end) return null
  for (let i = 0; i < TEAMS_94.most; i++) {
    const o = TEAMS_94.table + i * 4
    const team = ((rom[o] << 24) | (rom[o + 1] << 16) | (rom[o + 2] << 8) | rom[o + 3]) >>> 0
    if (team < at + size && at < team + TEAMS_94.room) return null
  }
  const out = inPlace ? rom : rom.slice()
  out.set(after, at + size)
  return { rom: out, at }
}

// Where the NHL '95 fighting patch's code has to go (nhl95fightdata.ts: its jumps and pointers are to there).
// While it is unused, room for anything else is found clear of it, so that the patch can always be put in.
export const NHL95_FIGHT_ROOM = { start: 0x1e0000, end: 0x1e0f4c }

// Room for `size` bytes in an NHL '95 ROM: as claimSpace, or in the WN95HL's ROMs before the data they keep at the
// end (claimBeforeTail; not with `beforeTail` false), but never over the fighting patch's place while that is
// unused. Where the room found would reach into it, it is found again as if the place were taken, so after it; where
// the room ends before it, it is where it would have been.
// Room for the editor's own NHL '95 data (not a hack's code), followed by END_TAG where no end mark follows it, and
// given back by releaseSpace (the review of 2026-12-22).
export const claimData95 = (rom: Uint8Array, size: number) => claimSpace95(rom, size, true, true, false, true)

// `ended`: data of the editor's, followed by END_TAG (as claimSpace).
export function claimSpace95(rom: Uint8Array, size: number, keepMark = true, beforeTail = true, inPlace = false, ended = false): { rom: Uint8Array; at: number } | null {
  const claim = (bytes: Uint8Array, mine: boolean) =>
    claimSpace(bytes, size, keepMark, mine, ended) ?? (beforeTail ? claimBeforeTail(bytes, size, mine, ended) : null)
  const { start, end } = NHL95_FIGHT_ROOM
  const first = claim(rom, inPlace)
  const clear = rom.length >= end && rom.subarray(start, end).every((byte) => byte === UNUSED)
  if (!first || !clear || first.at >= end || first.at + size <= start) return first
  const masked = rom.slice()
  masked.fill(0, start, end)
  // The masked copy is this function's own.
  const second = claim(masked, true)
  if (!second) return null
  second.rom.fill(UNUSED, start, end)
  return second
}

// Room for `size` bytes in a ROM whose last part is another tool's data, as the WN95HL's NHL '95 ROMs keep
// theirs (tiles and text) at the very end: at the start of the run of unused bytes just before that part, where
// the run is long enough (BLOCK at least) that it is surely unused and not part of a picture. Null where there
// is no such run, or it is too short.
export function claimBeforeTail(rom: Uint8Array, size: number, inPlace = false, ended = false): { rom: Uint8Array; at: number } | null {
  const BLOCK = 0x4000
  let end = rom.length
  while (end > 0 && rom[end - 1] === UNUSED) end--
  // Back over the tail's data, to the first long run before it.
  let i = end
  while (i > 0) {
    if (rom[i - 1] !== UNUSED) {
      i--
      continue
    }
    let start = i
    while (start > 0 && rom[start - 1] === UNUSED) start--
    if (i - start >= BLOCK) return i - start >= size + 4 * GAP ? claimBelow(rom, size, i - GAP, inPlace, ended) : null
    i = start
  }
  return null
}

// Where room freed in the middle of the ROM, with something added after it,
// ends: 'NOSEFREE' and where the room starts. So that, when what follows it is
// taken out too, the room is known to be NOSE4Web's to take back, and not a
// run of $FF in what was there before.
const FREED = [0x4e, 0x4f, 0x53, 0x45, 0x46, 0x52, 0x45, 0x45]
const TAG = FREED.length + 4

const allUnused = (rom: Uint8Array, from: number, to: number) => {
  for (let i = from; i < to; i++) if (rom[i] !== UNUSED) return false
  return true
}

// How many unused bytes in a row count as open room rather than the start of something's data.
const OPEN_RUN = 256

function freedBefore(rom: Uint8Array, end: number): number | null {
  if (end < TAG || !FREED.every((b, i) => rom[end - TAG + i] === b)) return null
  const start = ((rom[end - 4] << 24) | (rom[end - 3] << 16) | (rom[end - 2] << 8) | rom[end - 1]) >>> 0
  return start < end - TAG && allUnused(rom, start, end - TAG) ? start : null
}

// Gives back the room claimSpace gave, from `start` up to `end` for each
// part (in place). Where it is the last thing in the ROM, NOSE's end mark, if
// it follows with nothing after it, moves back to where the room started, as
// it was before the room was taken; room freed earlier just before that is
// taken back with it. Room with something after it is left marked as freed.
// Data that ended at `oldEnd` now ending at `newEnd`, in its own room (a smaller picture over a larger one): what is
// past it is given back (in place), and its END_TAG, where it had one, follows it again (the review of 2026-12-22:
// the rest of the room stayed taken).
export function shrinkSpace(rom: Uint8Array, newEnd: number, oldEnd: number): void {
  const tagged = endAfter(rom, oldEnd) !== oldEnd
  const after = tagged ? END_TAG.length : 0
  if (newEnd + after >= oldEnd) return
  releaseSpace(rom, [{ start: newEnd + after, end: oldEnd }])
  if (tagged) rom.set(END_TAG, newEnd)
}

export function releaseSpace(rom: Uint8Array, given: { start: number; end: number }[]): void {
  // Each with the END_TAG claimSpace put after it.
  const parts = given.map(({ start, end }) => ({ start, end: endAfter(rom, end) }))
  for (const { start, end } of parts) rom.fill(UNUSED, start, end)
  // In a 3 MB ROM, NOSE4Web's room ends below the fighting patch's code.
  let last = (rom.length === FIGHT_ROM ? SWITCHED_BELOW : rom.length) - 1
  while (last >= 0 && rom[last] === UNUSED) last--
  const marked = last >= 1 && rom[last - 1] === 0x60 && rom[last] === 0xfe
  // The end of what is used, and how far back it can go.
  const top = marked ? last - 1 : last + 1
  let end = top
  for (;;) {
    const back = parts.filter((p) => p.start < end && allUnused(rom, p.start, end)).reduce((low, p) => Math.min(low, p.start), end)
    // The freed room's tag ends right before what follows it, or GAP (and a byte to an even address) before it: in a
    // ROM without NOSE's end mark, room is claimed that far past the last thing in it (the review of 2026-12-22: the
    // tag stayed for good there, with the room before it).
    let tagEnd = back
    let freed = freedBefore(rom, back)
    for (let gap = 1; freed === null && gap <= GAP + 1 && back - gap >= 0 && rom[back - gap] === UNUSED; gap++) {
      freed = freedBefore(rom, back - gap)
      if (freed !== null) tagEnd = back - gap
    }
    if (freed !== null) {
      rom.fill(UNUSED, tagEnd - TAG, back)
      end = freed
    } else if (back < end) end = back
    else break
  }
  if (marked && end < top) {
    rom[top] = rom[top + 1] = UNUSED
    rom[end] = 0x60
    rom[end + 1] = 0xfe
  }
  // What is left between other things is marked, where it is long enough to be. Room with unused bytes right after
  // it is part of that run already and is not marked: marked, it cut the run, and room claimed before the WN95HL's
  // data at the end of their NHL '95 ROMs (claimBeforeTail) went after the mark each time, leaving what was freed
  // (the review of 2026-11-28: about 130 bytes lost a feature turned off and on, on W18).
  // Unused bytes right after: open room only where they run on a good way (or to the ROM's end); a few are the start
  // of the next thing's data (a table beginning $FFFF, say), and the room is marked as before (the review of
  // 2026-11-29: left unmarked, it was lost once the thing after it was freed too).
  const openAfter = (stop: number) => {
    let at = stop
    while (at < rom.length && rom[at] === UNUSED && at - stop < OPEN_RUN) at++
    return at === rom.length || at - stop >= OPEN_RUN
  }
  for (const { start, end: stop } of parts) {
    if (start < end && stop - start > TAG && allUnused(rom, start, stop) && stop < rom.length && !openAfter(stop)) {
      rom.set([...FREED, (start >>> 24) & 0xff, (start >>> 16) & 0xff, (start >>> 8) & 0xff, start & 0xff], stop - TAG)
    } else if (start < end && allUnused(rom, start, stop)) {
      // Open room now: room freed before it, whose tag ends at its start (or GAP and a byte before it), joins it, and
      // so on back (the review of 2026-12-22: before W18's data at the end, a tag stayed for good once the thing
      // after it was freed too).
      let at = start
      for (;;) {
        let freed: number | null = null
        let tagEnd = at
        for (let gap = 0; freed === null && gap <= GAP + 1 && at - gap >= 0 && (gap === 0 || rom[at - gap] === UNUSED); gap++) {
          freed = freedBefore(rom, at - gap)
          if (freed !== null) tagEnd = at - gap
        }
        if (freed === null) break
        rom.fill(UNUSED, tagEnd - TAG, tagEnd)
        at = freed
      }
    }
  }
}
