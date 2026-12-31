import { describe, expect, it } from 'vitest'
import { claimSpace, releaseSpace, shrinkSpace } from '../src/core/space'
import { expectSameBytes } from './samebytes'

// A small ROM: data, NOSE's end mark, then unused room.
function marked(): Uint8Array {
  const rom = new Uint8Array(0x80000).fill(0xff)
  rom.fill(0x11, 0, 0x1000)
  rom.set([0x60, 0xfe], 0x1000)
  return rom
}

function add(rom: Uint8Array, size: number, value: number) {
  const claimed = claimSpace(rom, size)!
  claimed.rom.fill(value, claimed.at, claimed.at + size)
  return { rom: claimed.rom, part: { start: claimed.at, end: claimed.at + size } }
}

describe('giving room back', () => {
  it('moves the end mark back when what is freed is last', () => {
    const before = marked()
    const a = add(before, 0x100, 0xaa)
    releaseSpace(a.rom, [a.part])
    expectSameBytes(a.rom, before)
  })

  it('marks room freed before something whose data starts with $FF, and takes it back once that is freed too', () => {
    const before = marked()
    const a = add(before, 0x100, 0xaa)
    const b = add(a.rom, 0x80, 0xbb)
    // B is a table beginning $FFFF.
    b.rom[b.part.start] = b.rom[b.part.start + 1] = 0xff
    releaseSpace(b.rom, [a.part])
    releaseSpace(b.rom, [b.part])
    expectSameBytes(b.rom, before)
  })

  it('marks room freed between two things, and takes it back with what follows', () => {
    const before = marked()
    const a = add(before, 0x100, 0xaa)
    const b = add(a.rom, 0x80, 0xbb)
    const rom = b.rom
    releaseSpace(rom, [a.part])
    // Still in use after it: b stays where it is, the end mark too.
    expect(rom.subarray(b.part.start, b.part.end).every((v) => v === 0xbb)).toBe(true)
    expect([rom[b.part.end], rom[b.part.end + 1]]).toEqual([0x60, 0xfe])
    expect(rom.subarray(a.part.start, a.part.end - 12).every((v) => v === 0xff)).toBe(true)
    // Then b out too: all of it is given back.
    releaseSpace(rom, [b.part])
    expectSameBytes(rom, before)
  })

  it('takes back several parts freed at once, whatever their order', () => {
    const before = marked()
    const a = add(before, 0x40, 0xaa)
    const b = add(a.rom, 0x40, 0xbb)
    const c = add(b.rom, 0x40, 0xcc)
    releaseSpace(c.rom, [c.part, a.part, b.part])
    expectSameBytes(c.rom, before)
  })

  it('leaves the end mark alone where something follows it, and room it did not give', () => {
    const before = marked()
    const a = add(before, 0x100, 0xaa)
    // Another tool's code after the mark.
    a.rom.fill(0xcd, a.part.end + 2, a.part.end + 0x20)
    const rom = a.rom.slice()
    releaseSpace(rom, [a.part])
    expect([rom[a.part.end], rom[a.part.end + 1]]).toEqual([0x60, 0xfe])
    expect(rom.subarray(a.part.end + 2, a.part.end + 0x20)).toEqual(a.rom.subarray(a.part.end + 2, a.part.end + 0x20))
    // Unused room that was there before, not given by claimSpace, is not taken: the mark never goes before where it was.
    const gap = marked()
    gap.fill(0xff, 0xf00, 0x1000)
    const g = add(gap, 0x100, 0xaa)
    releaseSpace(g.rom, [g.part])
    expect([g.rom[0x1000], g.rom[0x1001]]).toEqual([0x60, 0xfe])
  })

  it('in a ROM without the mark, takes back marked room too', () => {
    const before = marked()
    before[0x1000] = before[0x1001] = 0xff
    const a = add(before, 0x100, 0xaa)
    const b = add(a.rom, 0x80, 0xbb)
    releaseSpace(b.rom, [a.part])
    releaseSpace(b.rom, [b.part])
    expectSameBytes(b.rom, before)
  })
})

describe('claiming room', () => {
  it('always gives an even address, even after a NOSE end mark at an odd one (the 68000 runs code only there)', () => {
    // A 1 MB ROM whose used part ends with NOSE's mark, 60 FE, at an odd address.
    const rom = new Uint8Array(0x100000).fill(0xff)
    rom.fill(0x11, 0, 0x8001)
    rom.set([0x60, 0xfe], 0x8001)
    const claimed = claimSpace(rom, 10)!
    expect(claimed.at % 2).toBe(0)
    expect(claimed.at).toBe(0x8002)
    // The mark's stray first byte is unused, and the mark follows the room.
    expect(claimed.rom[0x8001]).toBe(0xff)
    expect([claimed.rom[0x8002 + 10], claimed.rom[0x8002 + 11]]).toEqual([0x60, 0xfe])
    // At an even address it is used as before.
    const even = new Uint8Array(0x100000).fill(0xff)
    even.fill(0x11, 0, 0x8000)
    even.set([0x60, 0xfe], 0x8000)
    expect(claimSpace(even, 10)!.at).toBe(0x8000)
  })

  it('makes a full ROM larger, 512 KB to 1 MB and 1 MB or 1.5 MB to 2 MB, and no larger', () => {
    for (const [from, to] of [[0x80000, 0x100000], [0x100000, 0x200000], [0x180000, 0x200000]]) {
      const claimed = claimSpace(new Uint8Array(from).fill(0x11), 0x100)!
      expect([claimed.rom.length, claimed.at >= from]).toEqual([to, true])
    }
    expect(claimSpace(new Uint8Array(0x200000).fill(0x11), 0x100)).toBeNull()
    // More than the larger ROM holds.
    expect(claimSpace(new Uint8Array(0x180000).fill(0x11), 0x80000)).toBeNull()
  })
})

// A ROM without NOSE's end mark (most league ROMs): the editor's data is followed by an end tag (the review of
// 2026-12-22), so data ending in $FF bytes is not taken for room.
describe('room in a ROM without the end mark', () => {
  const unmarked = () => {
    const rom = new Uint8Array(0x80000).fill(0xff)
    rom.fill(0x11, 0, 0x1000)
    return rom
  }

  it('keeps data ending in $FF bytes from the next claim, and gives it back whole', () => {
    const rom = unmarked()
    const first = claimSpace(rom, 0x20, false, true)!
    rom.fill(0x22, first.at, first.at + 0x10) // the last 16 bytes stay $FF
    const second = claimSpace(rom, 0x10, false, true)!
    expect(second.at).toBeGreaterThanOrEqual(first.at + 0x20)
    rom.fill(0x33, second.at, second.at + 0x10)
    releaseSpace(rom, [{ start: second.at, end: second.at + 0x10 }])
    releaseSpace(rom, [{ start: first.at, end: first.at + 0x20 }])
    expect(Buffer.compare(Buffer.from(rom), Buffer.from(unmarked()))).toBe(0)
  })

  it('gives back the rest of the room when its data gets shorter, keeping the tag after it', () => {
    const rom = unmarked()
    const first = claimSpace(rom, 0x40, false, true)!
    rom.fill(0x22, first.at, first.at + 0x40)
    rom.fill(0xff, first.at + 0x10, first.at + 0x40)
    shrinkSpace(rom, first.at + 0x10, first.at + 0x40)
    // The same as claiming the shorter room to begin with.
    const fresh = unmarked()
    const short = claimSpace(fresh, 0x10, false, true)!
    fresh.fill(0x22, short.at, short.at + 0x10)
    expect(Buffer.compare(Buffer.from(rom), Buffer.from(fresh))).toBe(0)
  })
})
